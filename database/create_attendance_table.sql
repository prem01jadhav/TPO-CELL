CREATE TABLE IF NOT EXISTS drive_attendance (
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
