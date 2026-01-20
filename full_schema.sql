CREATE DATABASE IF NOT EXISTS mytec_db;
USE mytec_db;

CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS application_statuses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL,
  department_id INT,
  employee_id VARCHAR(50) UNIQUE,
  display_name VARCHAR(255),
  remote_work_count INT DEFAULT 0,
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  application_date DATE,
  requested_date DATE,
  reason TEXT,
  status_id INT,
  is_special_approval BOOLEAN DEFAULT FALSE,
  start_time TIME,
  end_time TIME,
  approver_id INT,
  processed_at DATETIME,
  denial_reason TEXT,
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
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
);

-- Initial Data
INSERT IGNORE INTO departments (id, name) VALUES (1, '開発部'), (2, '営業部'), (3, '人事部');
INSERT IGNORE INTO application_statuses (id, name) VALUES (1, '申請中'), (2, '承認'), (3, '否認');
