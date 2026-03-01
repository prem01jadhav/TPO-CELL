-- TPO Cell ERP System Database Schema
-- MySQL Database

CREATE DATABASE IF NOT EXISTS tpo_erp_system;
USE tpo_erp_system;

-- Student Table
CREATE TABLE student (
    roll_no VARCHAR(20) PRIMARY KEY,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    phone VARCHAR(15),
    gender ENUM('Male', 'Female', 'Other'),
    date_of_birth DATE,
    
    -- Academic Details
    ssc_percentage DECIMAL(5,2),
    ssc_year VARCHAR(4),
    ssc_board VARCHAR(100),
    hsc_percentage DECIMAL(5,2),
    hsc_year VARCHAR(4),
    hsc_board VARCHAR(100),
    graduation_cgpa DECIMAL(3,2),
    graduation_year VARCHAR(4),
    graduation_branch VARCHAR(100),
    graduation_degree VARCHAR(100),
    graduation_course VARCHAR(100),
    backlogs INT DEFAULT 0,
    
    -- Postgraduation Details
    pg_semester1_cgpa DECIMAL(3,2),
    pg_semester2_cgpa DECIMAL(3,2),
    pg_backlogs INT DEFAULT 0,
    pg_degree VARCHAR(100),
    pg_course VARCHAR(100),
    
    -- Skills and Projects
    skills TEXT,
    strengths TEXT,
    weaknesses TEXT,
    projects TEXT,
    
    -- Address Details
    address_line1 VARCHAR(200),
    address_line2 VARCHAR(200),
    city VARCHAR(50),
    state VARCHAR(50),
    pincode VARCHAR(10),
    
    -- Profile Status
    profile_completed BOOLEAN DEFAULT FALSE,
    cv_path VARCHAR(255),
    offer_letter_path VARCHAR(255),
    
    -- Placement Status
    is_placed BOOLEAN DEFAULT FALSE,
    placed_company VARCHAR(100),
    placed_package DECIMAL(10,2),
    placed_date DATE,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Department Table
CREATE TABLE department (
    dept_id INT AUTO_INCREMENT PRIMARY KEY,
    dept_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    phone VARCHAR(15),
    address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Company Table
CREATE TABLE company (
    company_id INT AUTO_INCREMENT PRIMARY KEY,
    company_name VARCHAR(100) NOT NULL,
    hr_name VARCHAR(100),
    hr_email VARCHAR(100),
    hr_phone VARCHAR(15),
    address TEXT,
    website VARCHAR(200),
    description TEXT,
    pdf_path VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Collaborate Table (Company-Department Collaboration)
CREATE TABLE collaborate (
    collaborate_id INT AUTO_INCREMENT PRIMARY KEY,
    company_id INT,
    dept_id INT,
    academic_year VARCHAR(10) NOT NULL,
    job_description TEXT NOT NULL,
    job_role VARCHAR(100),
    eligibility_criteria TEXT,
    ssc_min_percentage DECIMAL(5,2),
    hsc_min_percentage DECIMAL(5,2),
    cgpa_min DECIMAL(3,2),
    max_backlogs INT,
    package_lpa DECIMAL(10,2),
    stipend DECIMAL(10,2),
    drive_date DATE,
    last_date_to_apply DATE,
    venue VARCHAR(200),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES company(company_id),
    FOREIGN KEY (dept_id) REFERENCES department(dept_id)
);

-- Placement Round Table
CREATE TABLE placement_round (
    round_id INT AUTO_INCREMENT PRIMARY KEY,
    collaborate_id INT,
    round_name VARCHAR(50) NOT NULL,
    round_description TEXT,
    round_date DATE,
    round_time TIME,
    venue VARCHAR(200),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (collaborate_id) REFERENCES collaborate(collaborate_id)
);

-- Give Table (Student Applications and Results)
CREATE TABLE give (
    give_id INT AUTO_INCREMENT PRIMARY KEY,
    roll_no VARCHAR(20),
    collaborate_id INT,
    application_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Round-wise Status
    aptitude_status ENUM('Not Applied', 'Applied', 'Selected', 'Rejected') DEFAULT 'Not Applied',
    technical_status ENUM('Not Applied', 'Applied', 'Selected', 'Rejected') DEFAULT 'Not Applied',
    hr_status ENUM('Not Applied', 'Applied', 'Selected', 'Rejected') DEFAULT 'Not Applied',
    final_status ENUM('Not Applied', 'Applied', 'Selected', 'Rejected') DEFAULT 'Not Applied',
    
    -- Additional Details
    remarks TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (roll_no) REFERENCES student(roll_no),
    FOREIGN KEY (collaborate_id) REFERENCES collaborate(collaborate_id)
);

-- Notice Table
CREATE TABLE notice (
    notice_id INT AUTO_INCREMENT PRIMARY KEY,
    dept_id INT,
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    notice_type ENUM('General', 'Placement Drive', 'Result', 'Urgent') DEFAULT 'General',
    visibility_date DATE,
    expiry_date DATE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (dept_id) REFERENCES department(dept_id)
);

-- Place_stud Table (Placed Students)
CREATE TABLE place_stud (
    place_id INT AUTO_INCREMENT PRIMARY KEY,
    roll_no VARCHAR(20),
    collaborate_id INT,
    company_name VARCHAR(100),
    package_lpa DECIMAL(10,2),
    offer_letter_path VARCHAR(255),
    placement_date DATE,
    confirmation_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (roll_no) REFERENCES student(roll_no),
    FOREIGN KEY (collaborate_id) REFERENCES collaborate(collaborate_id)
);

-- Drive Attendance Table
CREATE TABLE drive_attendance (
    attendance_id INT AUTO_INCREMENT PRIMARY KEY,
    collaborate_id INT,
    roll_no VARCHAR(20),
    attendance_status ENUM('Present', 'Absent', 'Late') DEFAULT 'Present',
    check_in_time TIME,
    check_out_time TIME,
    remarks TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (collaborate_id) REFERENCES collaborate(collaborate_id),
    FOREIGN KEY (roll_no) REFERENCES student(roll_no),
    UNIQUE KEY unique_attendance (collaborate_id, roll_no)
);

-- Insert default department (TPO)
INSERT INTO department (dept_name, email, password, phone) VALUES 
('Training and Placement Office', 'prem21@gmail.com', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj6ukx.LFvO6', '9699193961');

-- Create indexes for better performance
CREATE INDEX idx_student_roll_no ON student(roll_no);
CREATE INDEX idx_student_email ON student(email);
CREATE INDEX idx_collaborate_company ON collaborate(company_id);
CREATE INDEX idx_collaborate_dept ON collaborate(dept_id);
CREATE INDEX idx_give_student ON give(roll_no);
CREATE INDEX idx_give_collaborate ON give(collaborate_id);
CREATE INDEX idx_notice_dept ON notice(dept_id);
CREATE INDEX idx_place_stud_student ON place_stud(roll_no);

/* in cmd \prem01\Project\database */
/*"C:\xampp\mysql\bin\mysql" -u root -e "CREATE DATABASE tpo_erp_system;"*/

/*# 1. Start MySQL (XAMPP Control Panel)

# 2. Setup Database (one time)
cd d:\Prem01\Project\database
"C:\xampp\mysql\bin\mysql" -u root tpo_erp_system < schema.sql

# 3. Install Dependencies (one time)
cd d:\Prem01\Project\backend
npm install

# 4. Start Server (every time)
node server.js

# 5. Access Application
# Browser: http://localhost:3001*/