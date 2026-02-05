import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as MicrosoftStrategy } from 'passport-microsoft';
import session from 'express-session';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { Profile } from 'passport';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cors from 'cors';
import dotenv from 'dotenv';
import * as cheerio from 'cheerio';

dotenv.config();

const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174';
const allowedOrigins = new Set([
  frontendUrl,
  'http://localhost:5174',
  'http://localhost:5175'
]);

const app = express();
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// セッションの設定
app.use(session({
  secret: process.env.JWT_SECRET || 'your_default_session_secret',
  resave: false,
  saveUninitialized: true,
}));

// Passportの初期化
app.use(passport.initialize());
app.use(passport.session());

// データベース接続設定
const dbConfig: mysql.ConnectionOptions = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_DATABASE || 'sinkyu',
  port: Number(process.env.DB_PORT || 3306),
};

// 通知テーブルと否認理由カラムを追加する初期化関数
const initializeDatabase = async () => {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    // 通知テーブルを作成
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        application_id INT,
        message TEXT NOT NULL,
        type ENUM('approval', 'denial', 'update') NOT NULL,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (application_id) REFERENCES applications(id)
      )
    `);

    // ユーザーテーブルにemployee_idカラムを追加（まだ存在しない場合）
    try {
      await connection.execute(`
        ALTER TABLE users 
        ADD COLUMN employee_id VARCHAR(7) UNIQUE
      `);
    } catch (error) {
      console.log('employee_idカラムは既に存在するか、追加に失敗しました');
    }

    // ユーザーテーブルにdisplay_nameカラムを追加（まだ存在しない場合）
    try {
      await connection.execute(`
        ALTER TABLE users 
        ADD COLUMN display_name VARCHAR(255)
      `);
    } catch (error) {
      console.log('display_nameカラムは既に存在するか、追加に失敗しました');
    }

    await connection.end();
    console.log('データベースの初期化が完了しました');
  } catch (error) {
    console.error('データベース初期化エラー:', error);
    if (connection) await connection.end();
  }
};

// アプリ起動時にデータベースを初期化
initializeDatabase();

// Helper function to generate the next employee_id
async function generateNextEmployeeId(connection: mysql.Connection): Promise<string> {
  const [rows]: [any[], any] = await connection.execute(
    'SELECT employee_id FROM users WHERE employee_id IS NOT NULL ORDER BY employee_id DESC LIMIT 1'
  );

  let nextIdNum = 1;
  if (rows.length > 0 && rows[0].employee_id) {
    const lastId = rows[0].employee_id;
    const lastNum = parseInt(lastId.substring(1), 10);
    nextIdNum = lastNum + 1;
  }
  return `M${String(nextIdNum).padStart(5, '0')}`;
}

// --- Passport.jsの設定 ---

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
const microsoftClientId = process.env.MICROSOFT_CLIENT_ID?.trim();
const microsoftClientSecret = process.env.MICROSOFT_CLIENT_SECRET?.trim();

const googleOauthEnabled = Boolean(googleClientId && googleClientSecret);
const microsoftOauthEnabled = Boolean(microsoftClientId && microsoftClientSecret);

// Google認証のストラテジー設定
if (googleOauthEnabled) {
  passport.use(new GoogleStrategy({
    clientID: googleClientId as string,
    clientSecret: googleClientSecret as string,
    callbackURL: 'http://localhost:3001/auth/google/callback',
    scope: ['profile', 'email'],
    passReqToCallback: true // reqオブジェクトをコールバックに渡す
  },
    async (req: Request, _accessToken, _refreshToken, profile, done) => {
      let connection;
      try {
        connection = await mysql.createConnection(dbConfig);
        const email = profile.emails && profile.emails[0].value;

        if (!email) {
          return done(new Error('メールアドレスが取得できませんでした。'));
        }

        // ユーザーが既にログインしている場合 (アカウント連携フロー)
        if (req.user) {
          const loggedInUserId = (req.user as any).id;

          // 別のユーザーがこのGoogleアカウントを既に使用していないか確認
          const [existingGoogleUser]: [any[], any] = await connection.execute(
            'SELECT id FROM users WHERE email = ? AND id != ?',
            [email, loggedInUserId]
          );

          if (existingGoogleUser.length > 0) {
            return done(new Error('このGoogleアカウントは既にご利用のユーザーとは別のユーザーに紐づけられています。'));
          }

          // ログイン中ユーザーのemailを更新
          await connection.execute(
            'UPDATE users SET email = ? WHERE id = ?',
            [email, loggedInUserId]
          );

          // 更新されたユーザー情報を取得して返す
          const [updatedUserRows]: [any[], any] = await connection.execute(
            'SELECT u.id, u.email, u.password, u.role, u.department_id, u.employee_id as employeeId, u.display_name as name, d.name as departmentName FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?',
            [loggedInUserId]
          );
          await connection.end();
          return done(null, updatedUserRows[0]);
        }

        // 通常のログイン/新規登録フロー
        const [rows]: [any[], any] = await connection.execute(
          'SELECT u.id, u.email, u.password, u.role, u.department_id, u.employee_id as employeeId, u.display_name as name, d.name as departmentName FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.email = ?',
          [email]
        );

        if (rows.length > 0) {
          const user = rows[0];
          (user as any).isNew = false;
          await connection.end();
          return done(null, user);
        } else {
          const hashedPassword = await bcrypt.hash(Math.random().toString(36).slice(-8), 10);
          const generatedEmployeeId = await generateNextEmployeeId(connection);
          const newUser = {
            email: email,
            password: hashedPassword,
            role: '社員',
            department_id: 1,
            employee_id: generatedEmployeeId,
            display_name: profile.displayName || '未設定',
          };

          const [result]: [any, any] = await connection.execute(
            'INSERT INTO users (email, password, role, department_id, employee_id, display_name) VALUES (?, ?, ?, ?, ?, ?)',
            [newUser.email, newUser.password, newUser.role, newUser.department_id, newUser.employee_id, newUser.display_name]
          );

          const [userRows]: [any[], any] = await connection.execute(
            'SELECT u.id, u.email, u.password, u.role, u.department_id, u.employee_id as employeeId, u.display_name as name, d.name as departmentName FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?',
            [result.insertId]
          );
          if (userRows.length > 0) {
            (userRows[0] as any).isNew = true;
          }
          await connection.end();
          return done(null, userRows[0]);
        }
      } catch (error) {
        if (connection) await connection.end();
        return done(error);
      }
    }));
}

// Microsoft認証のストラテジー設定
if (microsoftOauthEnabled) {
  passport.use(new MicrosoftStrategy({
    clientID: microsoftClientId as string,
    clientSecret: microsoftClientSecret as string,
    callbackURL: 'http://localhost:3001/auth/microsoft/callback',
    scope: ['user.read'],
    tenant: 'common',
    passReqToCallback: true // reqオブジェクトをコールバックに渡す
  },
    async (req: Request, _accessToken: string, _refreshToken: string, profile: Profile, done: (error: any, user?: any) => void) => {
      let connection;
      try {
        connection = await mysql.createConnection(dbConfig);
        let email = profile.emails && profile.emails[0] ? profile.emails[0].value : null;

        if (!email && (profile as any).userPrincipalName) {
          email = (profile as any).userPrincipalName;
        }

        if (!email) {
          return done(new Error('Microsoftアカウントからメールアドレスが取得できませんでした。'));
        }

        // ユーザーが既にログインしている場合 (アカウント連携フロー)
        if (req.user) {
          const loggedInUserId = (req.user as any).id;

          // 別のユーザーがこのMicrosoftアカウントを既に使用していないか確認
          const [existingMicrosoftUser]: [any[], any] = await connection.execute(
            'SELECT id FROM users WHERE email = ? AND id != ?',
            [email, loggedInUserId]
          );

          if (existingMicrosoftUser.length > 0) {
            return done(new Error('このMicrosoftアカウントは既にご利用のユーザーとは別のユーザーに紐づけられています。'));
          }

          // ログイン中ユーザーのemailを更新
          await connection.execute(
            'UPDATE users SET email = ? WHERE id = ?',
            [email, loggedInUserId]
          );

          // 更新されたユーザー情報を取得して返す
          const [updatedUserRows]: [any[], any] = await connection.execute(
            'SELECT u.id, u.email, u.password, u.role, u.department_id, u.employee_id as employeeId, u.display_name as name, d.name as departmentName FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?',
            [loggedInUserId]
          );
          await connection.end();
          return done(null, updatedUserRows[0]);
        }

        // 通常のログイン/新規登録フロー
        const [rows]: [any[], any] = await connection.execute(
          'SELECT u.id, u.email, u.password, u.role, u.department_id, u.employee_id as employeeId, u.display_name as name, d.name as departmentName FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.email = ?',
          [email]
        );

        if (rows.length > 0) {
          const user = rows[0];
          (user as any).isNew = false;
          await connection.end();
          return done(null, user);
        } else {
          const hashedPassword = await bcrypt.hash(Math.random().toString(36).slice(-8), 10);
          const generatedEmployeeId = await generateNextEmployeeId(connection);
          const newUser = {
            email: email,
            password: hashedPassword,
            role: '社員',
            department_id: 1,
            employee_id: generatedEmployeeId,
            display_name: profile.displayName || '未設定',
          };

          const [result]: [any, any] = await connection.execute(
            'INSERT INTO users (email, password, role, department_id, employee_id, display_name) VALUES (?, ?, ?, ?, ?, ?)',
            [newUser.email, newUser.password, newUser.role, newUser.department_id, newUser.employee_id, newUser.display_name]
          );

          const [userRows]: [any[], any] = await connection.execute(
            'SELECT u.id, u.email, u.password, u.role, u.department_id, u.employee_id as employeeId, u.display_name as name, d.name as departmentName FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?',
            [result.insertId]
          );
          if (userRows.length > 0) {
            (userRows[0] as any).isNew = true;
          }
          await connection.end();
          return done(null, userRows[0]);
        }
      } catch (error) {
        if (connection) await connection.end();
        return done(error);
      }
    }));
}

// セッションにユーザー情報を保存
passport.serializeUser((user: any, done) => {
  done(null, user.id);
});

// セッションからユーザー情報を復元
passport.deserializeUser(async (id: number, done) => {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    const [rows]: [any[], any] = await connection.execute('SELECT u.*, d.name as departmentName, u.employee_id as employeeId, u.display_name, u.email FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?', [id]);
    await connection.end();
    if (rows.length > 0) {
      done(null, rows[0]);
    } else {
      done(new Error('ユーザーが見つかりません。'));
    }
  } catch (error) {
    if (connection) await connection.end();
    done(error);
  }
});

// ログインAPIエンドポイント
app.post('/api/login', async (req, res) => {
  const { employeeId, password } = req.body;

  if (!employeeId || !password) {
    return res.status(400).json({ message: '社員番号とパスワードを入力してください。' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    console.log('Login API: incoming', { employeeId });
    const [rows]: [any[], any] = await connection.execute('SELECT u.id, u.email, u.password, u.role, u.department_id, u.employee_id as employeeId, u.display_name, d.name as departmentName FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.employee_id = ?', [employeeId]);
    console.log('Login API: DB rows count =', rows.length, 'sample:', rows.length > 0 ? { employeeId: rows[0].employeeId, display_name: rows[0].display_name, role: rows[0].role } : null);

    if (rows.length === 0) {
      await connection.end();
      return res.status(401).json({ message: '社員番号またはパスワードが間違っています。' });
    }

    const user = rows[0];
    const isPasswordMatch = await bcrypt.compare(password, user.password);
    console.log('Login API: password match =', isPasswordMatch);

    if (!isPasswordMatch) {
      await connection.end();
      return res.status(401).json({ message: '社員番号またはパスワードが間違っています。' });
    }

    const hasDisplayName = !!((user as any).display_name && String((user as any).display_name).trim());
    const token = jwt.sign(
      {
        id: user.id,
        username: user.employeeId,
        role: user.role,
        departmentName: user.departmentName,
        employeeId: user.employeeId,
        name: (user as any).display_name || (user as any).name,
        email: user.email,
        needsProfileSetup: !hasDisplayName
      },
      process.env.JWT_SECRET || 'your_default_secret',
      { expiresIn: '1h' }
    );

    await connection.end();
    res.json({ token });

  } catch (error) {
    console.error('Login API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: 'サーバーエラーが発生しました。' });
  }
});

// --- 認証ミドルウェア ---
const authenticateToken = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (token == null) {
    return res.sendStatus(401);
  }

  jwt.verify(token, process.env.JWT_SECRET || 'your_default_secret', (err: any, user: any) => {
    if (err) {
      return res.sendStatus(403);
    }
    req.user = user;
    next();
  });
};

// --- 管理者チェックミドルウェア ---
const adminOnly = (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.role !== '管理者') {
    return res.sendStatus(403);
  }
  next();
};

type TrainStatusLevel = 'normal' | 'delay' | 'suspended';

type TrainStatusItem = {
  symbol: string;
  line: string;
  status: string;
  level: TrainStatusLevel;
  sourceUrl: string;
};

let trainStatusCache: { ts: number; data: TrainStatusItem[] } | null = null;
const TRAIN_STATUS_CACHE_TTL_MS = Number(process.env.TRAIN_STATUS_CACHE_TTL_MS || 60_000);

const YAHOO_KANTO_AREA_URL = 'https://transit.yahoo.co.jp/diainfo/area/4';

const LINE_SYMBOLS: Record<string, string> = {
  山手線: 'JY',
  京浜東北線: 'JK',
  宇都宮線: 'JU',
  東海道線: 'JT',
  横須賀線: 'JO',
  総武快速線: 'JO',
  京葉線: 'JE',
  埼京線: 'JA',
  中央・総武線各停: 'JB',
  中央線快速: 'JC',
  上野東京ライン: 'JU',
  湘南新宿ライン: 'JS',
  高崎線: 'JH',
  常磐線: 'JJ',
  成田線: 'JR',
  内房線: 'JN',
  外房線: 'JO',
  川越線: 'JI',
  東京メトロ: 'TM',
  都営: 'TS',
  京成線: 'KS',
  京急線: 'KK',
  北総鉄道: 'HS',
  // 東京メトロ各路線
  東京メトロ銀座線: 'G',
  東京メトロ丸ノ内線: 'M',
  東京メトロ日比谷線: 'H',
  東京メトロ東西線: 'T',
  東京メトロ千代田線: 'C',
  東京メトロ有楽町線: 'Y',
  東京メトロ半蔵門線: 'Z',
  東京メトロ南北線: 'N',
  東京メトロ副都心線: 'F',
};

type YahooLineTarget = {
  symbol: string;
  line: string;
  matchers: string[];
  fallbackUrl: string;
};

const YAHOO_TARGET_LINES: YahooLineTarget[] = [
  { symbol: LINE_SYMBOLS['山手線'], line: '山手線', matchers: ['山手線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/21/0' },
  { symbol: LINE_SYMBOLS['京浜東北線'], line: '京浜東北線', matchers: ['京浜東北', '京浜東北根岸'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/22/0' },
  { symbol: LINE_SYMBOLS['宇都宮線'], line: '宇都宮線', matchers: ['宇都宮線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/46/46' },
  { symbol: LINE_SYMBOLS['東海道線'], line: '東海道線', matchers: ['東海道本線', '東海道線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/27/0' },
  { symbol: LINE_SYMBOLS['埼京線'], line: '埼京線', matchers: ['埼京川越線[羽沢横浜国大～川越]'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/50/0'},
  { symbol: LINE_SYMBOLS['横須賀線'], line: '横須賀線', matchers: ['横須賀線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/29/0' },
  { symbol: LINE_SYMBOLS['総武快速線'], line: '総武快速線', matchers: ['総武線(快速)', '総武快速'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/61/0' },
  { symbol: LINE_SYMBOLS['中央・総武線各停'], line: '中央・総武線各停', matchers: ['中央総武線(各停)'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/61/0' },
  { symbol: LINE_SYMBOLS['京葉線'], line: '京葉線', matchers: ['京葉線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/69/0' },
  { symbol: LINE_SYMBOLS['上野東京ライン'], line: '上野東京ライン', matchers: ['上野東京ライン'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/627/0 '},
  { symbol: LINE_SYMBOLS['湘南新宿ライン'], line: '湘南新宿ライン', matchers: ['湘南新宿ライン'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/25/0 '},
  { symbol: LINE_SYMBOLS['京成線'], line: '京成線', matchers: ['京成本線', '京成線', '京成'], fallbackUrl: 'https://www.keisei.co.jp/unkou/unkou.php' },
  { symbol: LINE_SYMBOLS['京急線'], line: '京急線', matchers: ['京急線', '京急'], fallbackUrl: 'https://unkou.keikyu.co.jp/' },
  { symbol: LINE_SYMBOLS['北総鉄道'], line: '北総鉄道', matchers: ['北総線', '北総'], fallbackUrl: 'https://www.hokuso-railway.co.jp/' },

  // { symbol: LINE_SYMBOLS['東京メトロ'], line: '東京メトロ', matchers: ['東京メトロ'], fallbackUrl: 'https://www.tokyometro.jp/index.html' },

  { symbol: LINE_SYMBOLS['東京メトロ銀座線'], line: '東京メトロ銀座線', matchers: ['東京メトロ銀座線','銀座線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/132/0' },
  { symbol: LINE_SYMBOLS['東京メトロ丸ノ内線'], line: '東京メトロ丸ノ内線', matchers: ['東京メトロ丸ノ内線','丸ノ内線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/133/0' },
  { symbol: LINE_SYMBOLS['東京メトロ日比谷線'], line: '東京メトロ日比谷線', matchers: ['東京メトロ日比谷線','日比谷線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/134/0' },
  { symbol: LINE_SYMBOLS['東京メトロ東西線'], line: '東京メトロ東西線', matchers: ['東京メトロ東西線','東西線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/135/0' },
  { symbol: LINE_SYMBOLS['東京メトロ千代田線'], line: '東京メトロ千代田線', matchers: ['東京メトロ千代田線','千代田線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/136/0' },
  { symbol: LINE_SYMBOLS['東京メトロ有楽町線'], line: '東京メトロ有楽町線', matchers: ['東京メトロ有楽町線','有楽町線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/137/0' },
  { symbol: LINE_SYMBOLS['東京メトロ半蔵門線'], line: '東京メトロ半蔵門線', matchers: ['東京メトロ半蔵門線','半蔵門線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/138/0' },
  { symbol: LINE_SYMBOLS['東京メトロ南北線'], line: '東京メトロ南北線', matchers: ['東京メトロ南北線','南北線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/139/0' },
  { symbol: LINE_SYMBOLS['東京メトロ副都心線'], line: '東京メトロ副都心線', matchers: ['東京メトロ副都心線','副都心線'], fallbackUrl: 'https://transit.yahoo.co.jp/diainfo/540/0' },
];

function normalizeYahooUrl(href: string): string {
  if (href.startsWith('http')) return href;
  if (href.startsWith('/')) return `https://transit.yahoo.co.jp${href}`;
  return `https://transit.yahoo.co.jp/${href}`;
}

function extractYahooLineLinkMap(html: string): Map<string, string> {
  const $ = cheerio.load(html);
  const map = new Map<string, string>();
  $('a[href]').each((_i, el) => {
    const href = String($(el).attr('href') || '').trim();
    if (!href) return;
    if (!href.startsWith('/diainfo/') && !href.includes('transit.yahoo.co.jp/diainfo/')) return;
    const text = String($(el).text() || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    map.set(text, normalizeYahooUrl(href));
  });
  return map;
}

async function buildYahooTargetsFromArea(): Promise<Array<{ symbol: string; line: string; url: string }>> {
  const r = await fetch(YAHOO_KANTO_AREA_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0 (TrainStatusBot; +https://example.local)' },
  });
  const html = await r.text();
  const linkMap = extractYahooLineLinkMap(html);

  return YAHOO_TARGET_LINES.map((t) => {
    const entry = [...linkMap.entries()].find(([name]) => t.matchers.some((m) => name.includes(m)));
    return {
      symbol: t.symbol,
      line: t.line,
      url: entry?.[1] || t.fallbackUrl,
    };
  });
}

function parseYahooTrainStatus(html: string, symbol: string, line: string, sourceUrl: string): TrainStatusItem {
  const $ = cheerio.load(html);

  const troubleFound = $('dd.trouble').length > 0;
  const text = $('body').text().replace(/\s+/g, ' ').trim();
  const noInfo =
    text.includes('現在､事故･遅延に関する情報はありません') ||
    text.includes('現在、事故・遅延に関する情報はありません');
  const suspended = text.includes('運転見合わせ') || text.includes('運転を見合わせ');

  if (noInfo && !troubleFound) {
    return { symbol, line, status: '平常通り運行', level: 'normal', sourceUrl };
  }

  if (suspended) {
    return { symbol, line, status: '運転見合わせ', level: 'suspended', sourceUrl };
  }

  if (troubleFound) {
    return { symbol, line, status: '遅延', level: 'delay', sourceUrl };
  }

  return { symbol, line, status: '運行情報あり', level: 'delay', sourceUrl };
}

// --- 承認者または管理者チェックミドルウェア ---
const approverOrAdminOnly = (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.role !== '承認者' && req.user?.role !== '管理者') {
    return res.sendStatus(403);
  }
  next();
};

app.get('/api/train-status', authenticateToken, async (_req: Request, res: Response) => {
  try {
    const now = Date.now();
    if (trainStatusCache && now - trainStatusCache.ts < TRAIN_STATUS_CACHE_TTL_MS) {
      return res.json({ items: trainStatusCache.data, cached: true, updatedAt: trainStatusCache.ts });
    }

    const targets = await buildYahooTargetsFromArea();

    const results = await Promise.all(
      targets.map(async ({ symbol, line, url }) => {
        const r = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (TrainStatusBot; +https://example.local)',
          },
        });
        const html = await r.text();
        return parseYahooTrainStatus(html, symbol, line, url);
      })
    );

    trainStatusCache = { ts: now, data: results };
    return res.json({ items: results, cached: false, updatedAt: now });
  } catch (e) {
    console.error('Train status fetch error:', e);
    return res.status(500).json({ message: 'Failed to fetch train status.' });
  }
});

// --- 申請関連API ---

// 自分の申請一覧を取得 (ページング対応)
app.get('/api/applications/my', authenticateToken, async (req: Request, res: Response) => {
  let connection;
  try {
    const user = req.user;
    if (!user) {
      return res.sendStatus(401);
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = (page - 1) * limit;

    connection = await mysql.createConnection(dbConfig);

    const dataQuery = `
      SELECT a.id, u.employee_id as employeeId, u.display_name as username, u.department_id, d.name as departmentName, a.application_date as applicationDate, a.requested_date as requestedDate, a.reason, a.denial_reason as denialReason, s.name as status,
             a.processed_at as processedAt, approver.display_name as approverUsername, approver_department.name as approverDepartmentName, a.is_special_approval as isSpecialApproval, a.start_time as startTime, a.end_time as endTime
      FROM applications a
      JOIN application_statuses s ON a.status_id = s.id
      JOIN users u ON a.user_id = u.id
      LEFT JOIN users approver ON a.approver_id = approver.id
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN departments approver_department ON approver.department_id = approver_department.id
      WHERE a.user_id = ?
      ORDER BY a.is_special_approval DESC, processedAt DESC, a.application_date DESC
      LIMIT ${limit} OFFSET ${offset}
    `;
    const [applications] = await connection.execute(dataQuery, [user.id]);

    const countQuery = `
      SELECT COUNT(*) as totalCount
      FROM applications a
      WHERE a.user_id = ?
    `;
    const [countRows]: [any[], any] = await connection.execute(countQuery, [user.id]);
    const totalCount = countRows[0].totalCount;

    await connection.end();
    res.json({ applications, totalCount });
  } catch (error) {
    console.error('Get My Applications API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '申請一覧の取得に失敗しました。' });
  }
});

// 新しい申請を作成
app.post('/api/applications', authenticateToken, async (req: Request, res: Response) => {
  const { applicationDate, requestedDate, reason, isSpecialApproval, startTime, endTime, isPartialTelework } = req.body;
  const userId = req.user?.id;

  if (!applicationDate || !requestedDate || !reason) {
    return res.status(400).json({ message: '申請日、申請希望日、理由は必須です。' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    const pendingStatusId = 1;
    const query = 'INSERT INTO applications (user_id, application_date, requested_date, reason, status_id, is_special_approval, start_time, end_time, is_partial_telework) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';
    const [result]: [any, any] = await connection.execute(query, [userId, applicationDate, requestedDate, reason, pendingStatusId, isSpecialApproval, startTime, endTime, isPartialTelework]);

    const newApplicationId = result.insertId;
    const [rows]: [any[], any] = await connection.execute('SELECT id, user_id, application_date, requested_date, reason, status_id, is_special_approval, start_time, end_time, is_partial_telework FROM applications WHERE id = ?', [newApplicationId]);

    await connection.end();
    res.status(201).json(rows[0]);
  } catch (error) {
    console.error('Create Application API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '申請の作成に失敗しました。' });
  }
});

// --- 管理者用API ---

// すべての申請一覧を取得 (管理者専用、ページング対応)
app.get('/api/admin/applications', [authenticateToken, adminOnly], async (req: Request, res: Response) => {
  let connection;
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = (page - 1) * limit;
    const statusFilter = req.query.status as string;

    connection = await mysql.createConnection(dbConfig);

    let whereClause = '';
    const queryParams: (string | number)[] = [];

    if (statusFilter === 'pending') {
      whereClause = 'WHERE TRIM(s.name) LIKE ?';
      queryParams.push('%申請中%');
    } else if (statusFilter === 'processed') {
      whereClause = 'WHERE TRIM(s.name) LIKE ? OR TRIM(s.name) LIKE ?';
      queryParams.push('%承認%', '%否認%');
    }

    const dataQuery = `
      SELECT a.id, u.display_name as username, u.department_id, d.name as departmentName, a.application_date as applicationDate, a.requested_date as requestedDate, a.reason, a.denial_reason as denialReason, s.name as status,
             a.processed_at as processedAt, approver.display_name as approverUsername, approver_department.name as approverDepartmentName, a.is_special_approval as isSpecialApproval, a.start_time as startTime, a.end_time as endTime
      FROM applications a
      JOIN application_statuses s ON a.status_id = s.id
      JOIN users u ON a.user_id = u.id
      LEFT JOIN users approver ON a.approver_id = approver.id
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN departments approver_department ON approver.department_id = approver_department.id
      ${whereClause}
      ORDER BY a.is_special_approval DESC, processedAt DESC, a.application_date DESC
      LIMIT ${limit} OFFSET ${offset}
    `;
    const [applications] = await connection.execute(dataQuery, queryParams);

    const countQuery = `
      SELECT COUNT(*) as totalCount
      FROM applications a
      JOIN application_statuses s ON a.status_id = s.id
      ${whereClause}
    `;
    const [countRows]: [any[], any] = await connection.execute(countQuery, queryParams);
    const totalCount = countRows[0].totalCount;

    await connection.end();
    res.json({ applications, totalCount });
  } catch (error) {
    console.error('Get All Applications API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '全申請一覧の取得に失敗しました。' });
  }
});

// 承認済み申請の全件エクスポート用API (管理者専用)
app.get('/api/admin/export/applications', [authenticateToken, adminOnly], async (_req: Request, res: Response) => {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    const query = `
      SELECT 
        u.employee_id as employeeId, 
        u.display_name as username,
        a.application_date as applicationDate,
        a.requested_date as requestedDate,
        a.start_time as startTime,
        a.end_time as endTime,
        a.reason,
        a.is_special_approval as isSpecialApproval,
        approver.employee_id as approverEmployeeId,
        approver.display_name as approverUsername
      FROM applications a
      JOIN application_statuses s ON a.status_id = s.id
      JOIN users u ON a.user_id = u.id
      LEFT JOIN users approver ON a.approver_id = approver.id
      WHERE s.name = '承認'
      ORDER BY a.requested_date ASC
    `;

    const [applications] = await connection.execute(query);

    await connection.end();
    res.json({ applications });
  } catch (error) {
    console.error('Export Applications API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: 'エクスポート用データの取得に失敗しました。' });
  }
});

// --- 承認者用API ---

// 承認待ちの申請一覧を取得 (承認者・管理者専用、ページング対応)
app.get('/api/approver/applications', [authenticateToken, approverOrAdminOnly], async (req: Request, res: Response) => {
  let connection;
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = (page - 1) * limit;
    const statusFilter = req.query.status as string;

    connection = await mysql.createConnection(dbConfig);

    let whereClause = '';
    const queryParams: (string | number)[] = [];

    if (statusFilter === 'pending') {
      whereClause = 'WHERE TRIM(s.name) LIKE ?';
      queryParams.push('%申請中%');
    } else if (statusFilter === 'processed') {
      whereClause = 'WHERE TRIM(s.name) LIKE ? OR TRIM(s.name) LIKE ?';
      queryParams.push('%承認%', '%否認%');
    }

    const dataQuery = `
      SELECT a.id, u.employee_id as employeeId, u.display_name as username, u.department_id, d.name as departmentName, a.application_date as applicationDate, a.requested_date as requestedDate, a.reason, a.denial_reason as denialReason, s.name as status,
             a.processed_at as processedAt, approver.display_name as approverUsername, approver_department.name as approverDepartmentName, a.is_special_approval as isSpecialApproval, a.start_time as startTime, a.end_time as endTime
      FROM applications a
      JOIN application_statuses s ON a.status_id = s.id
      JOIN users u ON a.user_id = u.id
      LEFT JOIN users approver ON a.approver_id = approver.id
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN departments approver_department ON approver.department_id = approver_department.id
      ${whereClause}
      ORDER BY a.is_special_approval DESC, a.application_date DESC
      LIMIT ${limit} OFFSET ${offset}
    `;
    const [applications] = await connection.execute(dataQuery, queryParams);

    const countQuery = `
      SELECT COUNT(*) as totalCount
      FROM applications a
      JOIN application_statuses s ON a.status_id = s.id
      ${whereClause}
    `;
    const [countRows]: [any[], any] = await connection.execute(countQuery, queryParams);
    const totalCount = countRows[0].totalCount;

    await connection.end();
    res.json({ applications, totalCount });
  } catch (error) {
    console.error('Get Approver Applications API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '承認待ち申請一覧の取得に失敗しました。' });
  }
});

// すべてのリクエストをログに記録
app.use((req, _res, next) => {
  console.log(`${req.method} ${req.url}`, req.body);
  next();
});

// 申請のステータスを更新 (管理者専用)
app.put('/api/applications/:id/status', [authenticateToken, approverOrAdminOnly], async (req: Request, res: Response) => {
  const { id } = req.params;
  const { newStatus, denialReason } = req.body;
  const approverId = req.user?.id;

  console.log('申請ステータス更新リクエスト:', {
    id,
    newStatus,
    denialReason,
    approverId,
    requestBody: req.body,
    headers: req.headers
  });

  if (!newStatus || !id) {
    console.log('エラー: 申請IDと新しいステータスは必須です', {
      newStatus,
      id,
      newStatusType: typeof newStatus,
      idType: typeof id
    });
    return res.status(400).json({ message: '申請IDと新しいステータスは必須です。' });
  }

  if (newStatus === '否認' && !denialReason) {
    console.log('エラー: 否認する場合は理由が必須です');
    return res.status(400).json({ message: '否認する場合は理由を入力してください。' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    const [statusRows]: [any[], any] = await connection.execute('SELECT id FROM application_statuses WHERE name = ?', [newStatus]);
    if (statusRows.length === 0) {
      await connection.end();
      return res.status(400).json({ message: '無効なステータスです。' });
    }
    const newStatusId = statusRows[0].id;

    const updateQuery = newStatus === '否認'
      ? 'UPDATE applications SET status_id = ?, approver_id = ?, processed_at = NOW(), denial_reason = ? WHERE id = ?'
      : 'UPDATE applications SET status_id = ?, approver_id = ?, processed_at = NOW() WHERE id = ?';

    const updateParams = newStatus === '否認'
      ? [newStatusId, approverId, denialReason, id]
      : [newStatusId, approverId, id];

    const [result]: [any, any] = await connection.execute(updateQuery, updateParams);

    if (result.affectedRows === 0) {
      await connection.end();
      return res.status(404).json({ message: '指定された申請が見つかりません。' });
    }

    const [appRows]: [any[], any] = await connection.execute(
      'SELECT user_id, requested_date, denial_reason, is_partial_telework FROM applications WHERE id = ?',
      [id]
    );
    if (appRows.length > 0) {
      const { user_id: userId, requested_date: requestedDate, denial_reason: denialReasonFromDb, is_partial_telework: isPartialTelework } = appRows[0];

      let notificationMessage = '';
      let notificationType = '';

      const formattedDate = new Date(requestedDate).toLocaleDateString('ja-JP', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });

      if (newStatus === '承認') {
        notificationMessage = `${formattedDate}の在宅勤務申請が承認されました。`;
        notificationType = 'approval';
        const countToAdd = isPartialTelework ? 0.5 : 1.0;
        await connection.execute('UPDATE users SET remote_work_count = remote_work_count + ? WHERE id = ?', [countToAdd, userId]);
      } else if (newStatus === '否認') {
        const reason = denialReasonFromDb || denialReason || '理由なし';
        notificationMessage = `${formattedDate}の在宅勤務申請が否認されました。理由: ${reason}`;
        notificationType = 'denial';
      }

      if (notificationMessage) {
        await connection.execute(
          'INSERT INTO notifications (user_id, application_id, message, type) VALUES (?, ?, ?, ?)',
          [userId, id, notificationMessage, notificationType]
        );
      }
    }

    const [updatedRows]: [any[], any] = await connection.execute(
      `SELECT a.id, u.display_name as username, u.department_id, d.name as departmentName, a.application_date as applicationDate, a.requested_date as requestedDate, a.reason, a.denial_reason as denialReason, s.name as status,
              a.processed_at as processedAt, approver.display_name as approverUsername, approver_department.name as approverDepartmentName, a.is_special_approval as isSpecialApproval, a.start_time as startTime, a.end_time as endTime
       FROM applications a
       JOIN application_statuses s ON a.status_id = s.id
       JOIN users u ON a.user_id = u.id
       LEFT JOIN users approver ON a.approver_id = approver.id
       LEFT JOIN departments d ON u.department_id = d.id
       LEFT JOIN departments approver_department ON approver.department_id = approver_department.id
       WHERE a.id = ?`,
      [id]
    );

    await connection.end();
    res.json(updatedRows[0]);

  } catch (error) {
    console.error('Update Application Status API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '申請ステータスの更新に失敗しました。' });
  }
});

// 通知を取得するAPIエンドポイント
app.get('/api/notifications', authenticateToken, async (req: Request, res: Response) => {
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({ message: 'ユーザーIDが見つかりません。' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    const [notifications]: [any[], any] = await connection.execute(
      `SELECT 
        n.id as id,
        n.application_id as application_id,
        n.message as message,
        n.type as type,
        n.is_read as is_read,
        n.created_at as created_at,
        a.requested_date as requested_date
       FROM notifications n
       LEFT JOIN applications a ON n.application_id = a.id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC
       LIMIT 50`,
      [userId]
    );

    const [unreadCount]: [any[], any] = await connection.execute(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = FALSE',
      [userId]
    );

    await connection.end();

    console.log('通知データをクライアントに送信:', JSON.stringify(notifications.slice(0, 3), null, 2));

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    res.json({
      notifications,
      unreadCount: unreadCount[0].count
    });

  } catch (error) {
    console.error('Get Notifications API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '通知の取得に失敗しました。' });
  }
});

// 通知を既読にするAPIエンドポイント
app.put('/api/notifications/:id/read', authenticateToken, async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?.id;

  if (!id) {
    return res.status(400).json({ message: '通知IDは必須です。' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    const [result]: [any, any] = await connection.execute(
      'UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?',
      [id, userId]
    );

    if (result.affectedRows === 0) {
      await connection.end();
      return res.status(404).json({ message: '通知が見つからないか、アクセス権限がありません。' });
    }

    await connection.end();
    res.json({ message: '通知を既読にしました。' });

  } catch (error) {
    console.error('Mark Notification as Read API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '通知の既読処理に失敗しました。' });
  }
});

// 新しいユーザーを登録 (管理者専用)
app.post('/api/users', [authenticateToken, adminOnly], async (req: Request, res: Response) => {
  let { email } = req.body;
  const { password, role, departmentId, employeeId, display_name } = req.body;

  if (!display_name || !password || !role || !departmentId) {
    return res.status(400).json({ message: '社員名、パスワード、役割、部署は必須です。' });
  }

  if (!['社員', '承認者', '管理者'].includes(role)) {
    return res.status(400).json({ message: '役割は \'社員\', \'承認者\', \'管理者\' のいずれかである必要があります。' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    let finalEmployeeId = employeeId;
    if (!finalEmployeeId) {
      finalEmployeeId = await generateNextEmployeeId(connection);
    } else {
      const [existingEmployeeId]: [any[], any] = await connection.execute('SELECT id FROM users WHERE employee_id = ?', [finalEmployeeId]);
      if (existingEmployeeId.length > 0) {
        await connection.end();
        return res.status(409).json({ message: 'この社員番号は既に登録されています。' });
      }
    }

    if (!email) {
      email = `${finalEmployeeId}@example.com`; // emailが提供されない場合、プレースホルダーを生成
    }

    const [existingUsers]: [any[], any] = await connection.execute('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUsers.length > 0) {
      await connection.end();
      return res.status(409).json({ message: 'このメールアドレスは既に登録されています（プレースホルダーを含む）。' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const query = 'INSERT INTO users (email, password, role, department_id, employee_id, display_name) VALUES (?, ?, ?, ?, ?, ?)';
    const [result]: [any, any] = await connection.execute(query, [email, hashedPassword, role, departmentId, finalEmployeeId, display_name]);

    const newUserId = result.insertId;
    const [rows]: [any[], any] = await connection.execute('SELECT u.id, u.email, u.role, d.name as departmentName, u.employee_id as employeeId, u.display_name FROM users u JOIN departments d ON u.department_id = d.id WHERE u.id = ?', [newUserId]);

    await connection.end();
    res.status(201).json(rows[0]);

  } catch (error) {
    console.error('Create User API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: 'ユーザーの登録に失敗しました。' });
  }
});

// --- ユーザープロファイル設定API (初回ログイン時) ---
app.post('/api/user/setup-profile', authenticateToken, async (req: Request, res: Response) => {
  const { display_name, password, department_id, email } = req.body;
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({ message: '認証されていません。' });
  }
  if (!display_name) {
    return res.status(400).json({ message: '社員名は必須です。' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    const updates: string[] = [];
    const params: (string | number | null)[] = [];

    if (display_name) {
      updates.push('display_name = ?');
      params.push(display_name);
    }
    if (email) {
      updates.push('email = ?');
      params.push(email);
    }
    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      updates.push('password = ?');
      params.push(hashedPassword);
    }
    if (department_id) {
      updates.push('department_id = ?');
      params.push(department_id);
    }

    if (updates.length === 0) {
      return res.status(400).json({ message: '更新するフィールドがありません。' });
    }

    params.push(userId);
    const query = `UPDATE users SET ${updates.join(', ')} WHERE id = ?`;

    await connection.execute(query, params);

    const [updatedUserRows]: [any[], any] = await connection.execute(
      'SELECT u.id, u.email, u.role, u.department_id, d.name as departmentName, u.employee_id as employeeId, u.display_name FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?',
      [userId]
    );
    const updatedUser = updatedUserRows[0];

    const token = jwt.sign(
      {
        id: updatedUser.id,
        username: updatedUser.employeeId,
        role: updatedUser.role,
        departmentName: updatedUser.departmentName,
        employeeId: updatedUser.employeeId,
        name: updatedUser.display_name || updatedUser.name,
        email: updatedUser.email,
        needsProfileSetup: false
      },
      process.env.JWT_SECRET || 'your_default_secret',
      { expiresIn: '1h' }
    );

    await connection.end();
    res.json({ message: 'プロファイルが正常に設定されました。', token });

  } catch (error) {
    console.error('Setup Profile API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: 'プロファイル設定中にエラーが発生しました。' });
  }
});

// 全ユーザー一覧を取得 (管理者専用)
app.get('/api/admin/users', [authenticateToken, adminOnly], async (_req: Request, res: Response) => {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    const [users]: [any[], any] = await connection.execute('SELECT u.id, u.display_name, u.role, u.department_id as departmentId, d.name as departmentName, u.employee_id as employeeId, u.email FROM users u LEFT JOIN departments d ON u.department_id = d.id');
    await connection.end();
    res.json({ users });
  } catch (error) {
    console.error('Get All Users API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: 'ユーザー一覧の取得に失敗しました。' });
  }
});

// ユーザーの役割を更新 (管理者専用)
app.put('/api/admin/users/:id/role', [authenticateToken, adminOnly], async (req: Request, res: Response) => {
  const { id } = req.params;
  const { newRole, departmentId } = req.body;

  if (!newRole || !departmentId) {
    return res.status(400).json({ message: '新しい役割と部署は必須です。' });
  }

  if (!['社員', '承認者', '管理者'].includes(newRole)) {
    return res.status(400).json({ message: '役割は \'社員\', \'承認者\', \'管理者\' のいずれかである必要があります。' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    const query = 'UPDATE users SET role = ?, department_id = ? WHERE id = ?';
    const [result]: any = await connection.execute(query, [newRole, departmentId, id]);

    if (result.affectedRows === 0) {
      await connection.end();
      return res.status(404).json({ message: '指定されたユーザーが見つかりません。' });
    }

    await connection.end();
    res.json({ message: 'ユーザーの役割が更新されました。' });
  } catch (error) {
    console.error('Update User Role API Error:', error);
    if (connection) await connection.end();
    res.json({ message: 'ユーザーの役割の更新に失敗しました。' });
  }
});

// ユーザーを削除 (管理者専用)
app.delete('/api/admin/users/:id', [authenticateToken, adminOnly], async (req: Request, res: Response) => {
  const { id } = req.params;

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    await connection.beginTransaction();

    await connection.execute('DELETE FROM applications WHERE user_id = ?', [id]);

    const query = 'DELETE FROM users WHERE id = ?';
    const [result]: any = await connection.execute(query, [id]);

    if (result.affectedRows === 0) {
      await connection.rollback();
      await connection.end();
      return res.status(404).json({ message: '指定されたユーザーが見つかりません。' });
    }

    await connection.commit();
    await connection.end();
    res.json({ message: 'ユーザーと関連データが削除されました。' });
  } catch (error) {
    console.error('Delete User API Error:', error);
    if (connection) {
      await connection.rollback();
      await connection.end();
    }
    res.status(500).json({ message: 'ユーザーの削除に失敗しました。' });
  }
});

// 部署一覧を取得
app.get('/api/departments', authenticateToken, async (_req: Request, res: Response) => {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    const [departments]: [any[], any] = await connection.execute('SELECT id, name FROM departments');
    await connection.end();
    res.json({ departments });
  } catch (error) {
    console.error('Get Departments API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '部署一覧の取得に失敗しました。' });
  }
});

// ユーザーの統計情報を取得
app.get('/api/user/stats', authenticateToken, async (req: Request, res: Response) => {
  console.log('GET /api/user/stats called, user:', req.user);
  let connection;
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.sendStatus(401);
    }

    connection = await mysql.createConnection(dbConfig);
    const [rows]: [any[], any] = await connection.execute('SELECT display_name as username, remote_work_count FROM users WHERE id = ?', [userId]);

    if (rows.length === 0) {
      await connection.end();
      return res.status(404).json({ message: 'ユーザーが見つかりません。' });
    }

    await connection.end();
    res.json(rows[0]);
  } catch (error) {
    console.error('Get User Stats API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: 'ユーザー統計の取得に失敗しました。' });
  }
});

// 個別申請詳細を取得
app.get('/api/applications/:id', authenticateToken, async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?.id;

  if (!id) {
    return res.status(400).json({ message: '申請IDは必須です。' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    const query = `
      SELECT a.id, u.display_name as username, u.department_id, d.name as departmentName, a.application_date as applicationDate, a.requested_date as requestedDate, a.reason, a.denial_reason as denialReason, s.name as status,
             a.processed_at as processedAt, approver.display_name as approverUsername, approver_department.name as approverDepartmentName, a.is_special_approval as isSpecialApproval, a.start_time as startTime, a.end_time as endTime
      FROM applications a
      JOIN application_statuses s ON a.status_id = s.id
      JOIN users u ON a.user_id = u.id
      LEFT JOIN users approver ON a.approver_id = approver.id
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN departments approver_department ON approver.department_id = approver_department.id
      WHERE a.id = ? AND a.user_id = ?
    `;

    const [applications]: [any[], any] = await connection.execute(query, [id, userId]);

    if (applications.length === 0) {
      await connection.end();
      return res.status(404).json({ message: '申請が見つからないか、アクセス権限がありません。' });
    }

    await connection.end();
    res.json(applications[0]);

  } catch (error) {
    console.error('Get Application Detail API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '申請詳細の取得に失敗しました。' });
  }
});

// 承認済み申請一覧を取得
app.get('/api/applications/approved', authenticateToken, async (_req: Request, res: Response) => {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    const query = `
      SELECT
        u.display_name AS employeeName,
        DATE_FORMAT(a.application_date, '%Y-%m-%d') AS applicationDate
      FROM
        applications a
      JOIN
        users u ON a.user_id = u.id
      WHERE
        a.status_id = 2 AND a.approver_id IS NOT NULL
      ORDER BY
        a.requested_date DESC;
    `;
    const [approvedApplications]: [any[], any] = await connection.execute(query);

    await connection.end();
    res.json(approvedApplications);
  } catch (error) {
    console.error('Get Approved Applications API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '承認済み申請の取得に失敗しました。' });
  }
});

// カレンダー用: 自分の承認済み在宅勤務日を取得
app.get('/api/calendar/my-approved', authenticateToken, async (req: Request, res: Response) => {
  let connection;
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.sendStatus(401);
    }

    connection = await mysql.createConnection(dbConfig);
    const query = `
      SELECT
        a.id,
        a.requested_date,
        a.start_time,
        a.end_time,
        u.display_name as username,
        a.is_partial_telework
      FROM
        applications a
      JOIN
        users u ON a.user_id = u.id
      WHERE
        a.user_id = ? AND a.status_id = 2 AND a.approver_id IS NOT NULL
      ORDER BY
        a.requested_date ASC;
    `;
    const [applications]: [any[], any] = await connection.execute(query, [userId]);

    console.log('My calendar data fetched for user', userId, ':', applications);

    await connection.end();
    res.json(applications);
  } catch (error) {
    console.error('Get My Calendar API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: 'カレンダーデータの取得に失敗しました。' });
  }
});

// カレンダー用: 全社員の承認済み在宅勤務日を取得（管理者用）
app.get('/api/calendar/all-approved', authenticateToken, adminOnly, async (_req: Request, res: Response) => {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    const query = `
      SELECT
        DATE(a.requested_date) as date,
        COUNT(*) as count,
        GROUP_CONCAT(
          CONCAT(
            COALESCE(u.display_name, 'Unknown'), 
            '|', 
            COALESCE(TIME_FORMAT(a.start_time, '%H:%i'), '00:00'), 
            '-', 
            COALESCE(TIME_FORMAT(a.end_time, '%H:%i'), '00:00')
          )
          SEPARATOR ';;'
        ) as details
      FROM
        applications a
      JOIN
        users u ON a.user_id = u.id
      WHERE
        a.status_id = 2 
        AND a.approver_id IS NOT NULL
        AND a.start_time IS NOT NULL
        AND a.end_time IS NOT NULL
      GROUP BY
        DATE(a.requested_date)
      ORDER BY
        date ASC;
    `;
    const [applications]: [any[], any] = await connection.execute(query);

    console.log('Calendar data fetched:', applications);
    console.log('Number of dates with approved applications:', applications.length);

    await connection.end();
    res.json(applications);
  } catch (error) {
    console.error('Get All Calendar API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: 'カレンダーデータの取得に失敗しました。' });
  }
});

// --- Google OAuth 認証エンドポイント ---

// Google認証を開始
app.get('/auth/google', (req: Request, res: Response, next: NextFunction) => {
  if (!googleOauthEnabled) {
    return res.status(503).json({ message: 'Google OAuth is not configured.' });
  }
  return passport.authenticate('google', { prompt: 'select_account' })(req, res, next);
});

// Google認証のコールバック
app.get('/auth/google/callback', (req: Request, res: Response, next: NextFunction) => {
  if (!googleOauthEnabled) {
    return res.status(503).json({ message: 'Google OAuth is not configured.' });
  }
  return passport.authenticate('google', { failureRedirect: `${frontendUrl}/login?error=google_auth_failed`, session: false })(req, res, next);
},
  (req: Request, res: Response) => {
    const user = req.user;
    if (!user) {
      return res.redirect(`${frontendUrl}/login?error=auth_failed`);
    }

    const isNew = (user as any).isNew === true;
    const hasDisplayName = !!((user as any).display_name && String((user as any).display_name).trim());
    const needsProfileSetup = isNew ? !hasDisplayName : false;

    const token = jwt.sign(
      {
        id: user.id,
        username: user.employeeId,
        role: user.role,
        departmentName: user.departmentName,
        employeeId: user.employeeId,
        name: (user as any).display_name || (user as any).name,
        email: user.email,
        needsProfileSetup
      },
      process.env.JWT_SECRET || 'your_default_secret',
      { expiresIn: '1h' }
    );

    res.redirect(`${frontendUrl}/auth/callback?token=${token}`);
  }
);

// ログアウト処理
app.post('/api/logout', (req: Request, res: Response) => {
  req.logout((logoutErr) => {
    if (logoutErr) {
      console.error('Logout error:', logoutErr);
    }

    req.session.destroy((sessionErr) => {
      if (sessionErr) {
        console.error('Session destruction error:', sessionErr);
        return res.status(500).json({ message: 'ログアウト中にセッションの破棄に失敗しました。' });
      }

      res.clearCookie('connect.sid');
      res.status(200).json({ message: '正常にログアウトしました。' });
    });
  });
});

// --- Microsoft OAuth 認証エンドポイント ---

// Microsoft認証を開始
app.get('/auth/microsoft', (req: Request, res: Response, next: NextFunction) => {
  if (!microsoftOauthEnabled) {
    return res.status(503).json({ message: 'Microsoft OAuth is not configured.' });
  }
  return passport.authenticate('microsoft', { prompt: 'select_account' })(req, res, next);
});

// Microsoft認証のコールバック
app.get('/auth/microsoft/callback', (req: Request, res: Response, next: NextFunction) => {
  if (!microsoftOauthEnabled) {
    return res.status(503).json({ message: 'Microsoft OAuth is not configured.' });
  }
  return passport.authenticate('microsoft', { failureRedirect: `${frontendUrl}/login?error=microsoft_auth_failed`, session: false })(req, res, next);
},
  (req: Request, res: Response) => {
    const user = req.user;
    if (!user) {
      return res.redirect(`${frontendUrl}/login?error=auth_failed`);
    }

    const isNew = (user as any).isNew === true;
    const hasDisplayName = !!((user as any).display_name && String((user as any).display_name).trim());
    const needsProfileSetup = isNew ? !hasDisplayName : false;

    const token = jwt.sign(
      {
        id: user.id,
        username: user.employeeId,
        role: user.role,
        departmentName: user.departmentName,
        employeeId: user.employeeId,
        name: (user as any).display_name || (user as any).name,
        email: user.email,
        needsProfileSetup
      },
      process.env.JWT_SECRET || 'your_default_secret',
      { expiresIn: '1h' }
    );

    res.redirect(`http://localhost:5174/auth/callback?token=${token}`);
  }
);

// --- 管理者用API ---

// 全部署取得エンドポイント
app.get('/api/admin/departments', authenticateToken, async (req: Request, res: Response) => {
  let connection;
  try {
    // 管理者権限チェック
    if ((req as any).user.role !== '管理者') {
      return res.status(403).json({ message: '権限がありません。' });
    }

    connection = await mysql.createConnection(dbConfig);
    const [rows]: [any[], any] = await connection.execute('SELECT name FROM departments ORDER BY name');
    const departments = rows.map((row: { name: string }) => row.name);

    await connection.end();
    res.json(departments);
  } catch (error) {
    console.error('部署取得エラー:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '部署の取得に失敗しました。' });
  }
});

// 一括ユーザー登録 (管理者専用)
app.post('/api/admin/users/batch', [authenticateToken, adminOnly], async (req: Request, res: Response) => {
  let connection;
  try {
    const usersToRegister: Array<{
      employeeId: string;
      display_name: string;
      email?: string;
      password: string;
      departmentName: string;
      role: string;
    }> = req.body.users;

    if (!Array.isArray(usersToRegister) || usersToRegister.length === 0) {
      return res.status(400).json({ message: 'ユーザーデータが不正です。' });
    }

    const results: Array<{ employeeId: string; status: 'success' | 'skipped' | 'error'; message: string }> = [];
    const approvedNewDepartments: string[] = req.body.approvedNewDepartments || [];

    connection = await mysql.createConnection(dbConfig);

    // 部署名からIDへのマッピングを取得
    const [departmentRows]: [any[], any] = await connection.execute('SELECT id, name FROM departments');
    const departmentMap = new Map<string, number>();
    departmentRows.forEach((row: { id: number; name: string }) => {
      departmentMap.set(row.name, row.id);
    });

    // 新規部署を検出
    const allDepartmentNames = new Set<string>();
    usersToRegister.forEach(user => {
      if (user.departmentName) {
        allDepartmentNames.add(user.departmentName);
      }
    });

    const newDepartments: string[] = [];
    allDepartmentNames.forEach(deptName => {
      if (!departmentMap.has(deptName)) {
        newDepartments.push(deptName);
      }
    });

    // 新規部署があり、まだ承認されていない場合は承認を求める
    if (newDepartments.length > 0 && approvedNewDepartments.length === 0) {
      await connection.end();
      return res.status(200).json({
        requiresApproval: true,
        newDepartments: newDepartments,
        message: '新しい部署が検出されました。承認してください。'
      });
    }

    // 承認された新規部署を作成
    for (const deptName of approvedNewDepartments) {
      if (!departmentMap.has(deptName)) {
        const [insertResult]: [any, any] = await connection.execute(
          'INSERT INTO departments (name) VALUES (?)',
          [deptName]
        );
        const newDeptId = insertResult.insertId as number;
        departmentMap.set(deptName, newDeptId);
        console.log(`新しい部署を作成しました: ${deptName} (ID: ${newDeptId})`);
      }
    }

    // 各ユーザーを処理
    for (const user of usersToRegister) {
      try {
        const { employeeId, display_name, email, password, departmentName, role } = user;

        // バリデーション（emailは必須ではない）
        if (!employeeId || !display_name || !password || !departmentName || !role) {
          results.push({ employeeId: employeeId || '不明', status: 'error', message: '必須項目が不足しています。' });
          continue;
        }

        // 役割のバリデーション
        if (!['社員', '承認者', '管理者'].includes(role)) {
          results.push({ employeeId, status: 'error', message: `無効な役割: ${role}` });
          continue;
        }

        // 部署名から部署IDを取得
        let departmentId = departmentMap.get(departmentName);
        if (!departmentId) {
          // 承認されていない新規部署の場合はエラー
          results.push({ employeeId, status: 'error', message: `部署「${departmentName}」が承認されていません。` });
          continue;
        }

        // 社員番号の重複チェック
        const [existingEmployeeId]: [any[], any] = await connection.execute(
          'SELECT id FROM users WHERE employee_id = ?',
          [employeeId]
        );
        if (existingEmployeeId.length > 0) {
          results.push({ employeeId, status: 'error', message: 'この社員番号は既に登録されています。' });
          continue;
        }

        // メールアドレスが提供されていない場合、プレースホルダーを生成
        const finalEmail = email || `${employeeId.toLowerCase()}@placeholder.local`;

        // メールアドレスの重複チェック
        const [existingEmail]: [any[], any] = await connection.execute(
          'SELECT id FROM users WHERE email = ?',
          [finalEmail]
        );
        if (existingEmail.length > 0) {
          results.push({ employeeId, status: 'error', message: 'このメールアドレスは既に登録されています。' });
          continue;
        }

        // パスワードをハッシュ化
        const hashedPassword = await bcrypt.hash(password, 10);

        // ユーザーを挿入
        await connection.execute(
          'INSERT INTO users (email, password, role, department_id, employee_id, display_name) VALUES (?, ?, ?, ?, ?, ?)',
          [finalEmail, hashedPassword, role, departmentId, employeeId, display_name]
        );

        results.push({ employeeId, status: 'success', message: '登録成功' });
      } catch (userError: any) {
        console.error(`Error registering user ${user.employeeId}:`, userError);
        results.push({ employeeId: user.employeeId || '不明', status: 'error', message: userError.message || 'ユーザー登録中にエラーが発生しました。' });
      }
    }

    await connection.end();
    res.status(200).json({ results });
  } catch (error) {
    console.error('Batch User Registration API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '一括ユーザー登録に失敗しました。' });
  }
});
// 一括ユーザー登録 (管理者専用)
app.post('/api/admin/users/batch', [authenticateToken, adminOnly], async (req: Request, res: Response) => {
  let connection;
  try {
    const usersToRegister: Array<{
      employeeId: string;
      display_name: string;
      email?: string;
      password: string;
      departmentName: string;
      role: string;
    }> = req.body.users;

    if (!Array.isArray(usersToRegister) || usersToRegister.length === 0) {
      return res.status(400).json({ message: 'ユーザーデータが不正です。' });
    }

    const results: Array<{ employeeId: string; status: 'success' | 'error'; message: string }> = [];

    connection = await mysql.createConnection(dbConfig);

    // 部署名からIDへのマッピングを取得
    const [departmentRows]: [any[], any] = await connection.execute('SELECT id, name FROM departments');
    const departmentMap = new Map<string, number>();
    departmentRows.forEach((row: { id: number; name: string }) => {
      departmentMap.set(row.name, row.id);
    });

    // 各ユーザーを処理
    for (const user of usersToRegister) {
      try {
        const { employeeId, display_name, email, password, departmentName, role } = user;

        // バリデーション（emailは必須ではない）
        if (!employeeId || !display_name || !password || !departmentName || !role) {
          results.push({ employeeId: employeeId || '不明', status: 'error', message: '必須項目が不足しています。' });
          continue;
        }

        // 役割のバリデーション
        if (!['社員', '承認者', '管理者'].includes(role)) {
          results.push({ employeeId, status: 'error', message: `無効な役割: ${role}` });
          continue;
        }

        // 部署名から部署IDを取得、存在しない場合は新規作成
        let departmentId = departmentMap.get(departmentName);
        if (!departmentId) {
          const [insertResult]: [any, any] = await connection.execute(
            'INSERT INTO departments (name) VALUES (?)',
            [departmentName]
          );
          departmentId = insertResult.insertId as number; // 型アサーションで number に固定
          departmentMap.set(departmentName, departmentId);
          console.log(`新しい部署を作成しました: ${departmentName} (ID: ${departmentId})`);
        }

        // 社員番号の重複チェック
        const [existingEmployeeId]: [any[], any] = await connection.execute(
          'SELECT id FROM users WHERE employee_id = ?',
          [employeeId]
        );
        if (existingEmployeeId.length > 0) {
          results.push({ employeeId, status: 'error', message: 'この社員番号は既に登録されています。' });
          continue;
        }

        // メールアドレスが提供されていない場合、プレースホルダーを生成
        const finalEmail = email || `${employeeId.toLowerCase()}@placeholder.local`;

        // メールアドレスの重複チェック
        const [existingEmail]: [any[], any] = await connection.execute(
          'SELECT id FROM users WHERE email = ?',
          [finalEmail]
        );
        if (existingEmail.length > 0) {
          results.push({ employeeId, status: 'error', message: 'このメールアドレスは既に登録されています。' });
          continue;
        }

        // パスワードをハッシュ化
        const hashedPassword = await bcrypt.hash(password, 10);

        // ユーザーを挿入
        await connection.execute(
          'INSERT INTO users (email, password, role, department_id, employee_id, display_name) VALUES (?, ?, ?, ?, ?, ?)',
          [finalEmail, hashedPassword, role, departmentId, employeeId, display_name]
        );

        results.push({ employeeId, status: 'success', message: '登録成功' });
      } catch (userError: any) {
        console.error(`Error registering user ${user.employeeId}:`, userError);
        results.push({ employeeId: user.employeeId || '不明', status: 'error', message: userError.message || 'ユーザー登録中にエラーが発生しました。' });
      }
    }

    await connection.end();
    res.status(200).json({ results });
  } catch (error) {
    console.error('Batch User Registration API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '一括ユーザー登録に失敗しました。' });
  }
});
// 一括ユーザー登録 (管理者専用)
app.post('/api/admin/users/batch', [authenticateToken, adminOnly], async (req: Request, res: Response) => {
  let connection;
  try {
    const usersToRegister: Array<{
      employeeId: string;
      display_name: string;
      email?: string;
      password: string;
      departmentName: string;
      role: string;
    }> = req.body.users;

    if (!Array.isArray(usersToRegister) || usersToRegister.length === 0) {
      return res.status(400).json({ message: 'ユーザーデータが不正です。' });
    }

    const results: Array<{ employeeId: string; status: 'success' | 'error'; message: string }> = [];

    connection = await mysql.createConnection(dbConfig);

    // 部署名からIDへのマッピングを取得
    const [departmentRows]: [any[], any] = await connection.execute('SELECT id, name FROM departments');
    const departmentMap = new Map<string, number>();
    departmentRows.forEach((row: { id: number; name: string }) => {
      departmentMap.set(row.name, row.id);
    });

    // 各ユーザーを処理
    for (const user of usersToRegister) {
      try {
        const { employeeId, display_name, email, password, departmentName, role } = user;

        // バリデーション（emailは必須ではない）
        if (!employeeId || !display_name || !password || !departmentName || !role) {
          results.push({ employeeId: employeeId || '不明', status: 'error', message: '必須項目が不足しています。' });
          continue;
        }

        // 役割のバリデーション
        if (!['社員', '承認者', '管理者'].includes(role)) {
          results.push({ employeeId, status: 'error', message: `無効な役割: ${role}` });
          continue;
        }

        // 部署名から部署IDを取得、存在しない場合は新規作成
        let departmentId = departmentMap.get(departmentName);
        if (!departmentId) {
          const [insertResult]: [any, any] = await connection.execute(
            'INSERT INTO departments (name) VALUES (?)',
            [departmentName]
          );
          departmentId = insertResult.insertId as number; // 型アサーションで number に固定
          departmentMap.set(departmentName, departmentId);
          console.log(`新しい部署を作成しました: ${departmentName} (ID: ${departmentId})`);
        }

        // 社員番号の重複チェック
        const [existingEmployeeId]: [any[], any] = await connection.execute(
          'SELECT id FROM users WHERE employee_id = ?',
          [employeeId]
        );
        if (existingEmployeeId.length > 0) {
          results.push({ employeeId, status: 'error', message: 'この社員番号は既に登録されています。' });
          continue;
        }

        // メールアドレスが提供されていない場合、プレースホルダーを生成
        const finalEmail = email || `${employeeId.toLowerCase()}@placeholder.local`;

        // メールアドレスの重複チェック
        const [existingEmail]: [any[], any] = await connection.execute(
          'SELECT id FROM users WHERE email = ?',
          [finalEmail]
        );
        if (existingEmail.length > 0) {
          results.push({ employeeId, status: 'error', message: 'このメールアドレスは既に登録されています。' });
          continue;
        }

        // パスワードをハッシュ化
        const hashedPassword = await bcrypt.hash(password, 10);

        // ユーザーを挿入
        await connection.execute(
          'INSERT INTO users (email, password, role, department_id, employee_id, display_name) VALUES (?, ?, ?, ?, ?, ?)',
          [finalEmail, hashedPassword, role, departmentId, employeeId, display_name]
        );

        results.push({ employeeId, status: 'success', message: '登録成功' });
      } catch (userError: any) {
        console.error(`Error registering user ${user.employeeId}:`, userError);
        results.push({ employeeId: user.employeeId || '不明', status: 'error', message: userError.message || 'ユーザー登録中にエラーが発生しました。' });
      }
    }

    await connection.end();
    res.status(200).json({ results });
  } catch (error) {
    console.error('Batch User Registration API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: '一括ユーザー登録に失敗しました。' });
  }
});
// パスワード変更リクエスト（ユーザーから管理者へ通知）
app.post('/api/users/request-password-change', authenticateToken, async (req: Request, res: Response) => {
  let connection;
  try {
    const user = req.user;
    if (!user) return res.status(401).json({ message: '認証されていません。' });

    connection = await mysql.createConnection(dbConfig);

    const [admins]: [any[], any] = await connection.execute('SELECT id, display_name, email, employee_id FROM users WHERE role = ?', ['管理者']);

    if (!admins || admins.length === 0) {
      await connection.end();
      return res.status(404).json({ message: '管理者が見つかりません。' });
    }

    const requesterName = (user as any).display_name || (user as any).name || (user as any).employeeId || '不明なユーザー';
    const requesterEmail = (user as any).email || req.body.email || '不明なメールアドレス';
    const message = `${requesterName} (${requesterEmail}) がパスワード変更をリクエストしました。`;

    const insertPromises = admins.map((admin) => {
      return connection!.execute(
        'INSERT INTO notifications (user_id, application_id, message, type) VALUES (?, NULL, ?, ?)'
        , [admin.id, message, 'update']
      );
    });

    await Promise.all(insertPromises);
    await connection.end();

    res.json({ message: '管理者へパスワード変更申請を送信しました。' });
  } catch (error) {
    console.error('Request Password Change API Error:', error);
    if (connection) await connection.end();
    res.status(500).json({ message: 'パスワード変更申請の送信に失敗しました。' });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});