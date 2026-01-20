CREATE DATABASE IF NOT EXISTS mytec;
USE mytec;

CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL
);

INSERT IGNORE INTO departments (id, name) VALUES (1, '開発部'), (2, '営業部'), (3, '人事部');

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL, -- '社員', '管理者', '承認者'
  department_id INT,
  employee_id VARCHAR(20) UNIQUE,
  display_name VARCHAR(255),
  remote_work_count DECIMAL(5, 1) DEFAULT 0.0,
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS application_statuses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL
);

INSERT IGNORE INTO application_statuses (id, name) VALUES (1, '申請中'), (2, '承認'), (3, '否認');

CREATE TABLE IF NOT EXISTS applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  application_date DATE,
  requested_date DATE,
  reason TEXT,
  denial_reason TEXT,
  status_id INT DEFAULT 1,
  approver_id INT,
  processed_at DATETIME,
  is_special_approval BOOLEAN DEFAULT FALSE,
  start_time TIME,
  end_time TIME,
  is_partial_telework BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (status_id) REFERENCES application_statuses(id),
  FOREIGN KEY (approver_id) REFERENCES users(id)
);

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
);
