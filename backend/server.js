const express = require('express');
const path = require('path');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcrypt');
const mysql = require('mysql2');
const multer = require('multer');
const nodemailer = require('nodemailer');
require('dotenv').config();

// Nodemailer Transporter
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: process.env.SMTP_PORT || 587,
    secure: false, // true for 465, false for other ports
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});
const app = express();
const PORT = process.env.PORT || 3000;

// Database Connection
const db = mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'tpo_erp_system'
});

db.connect((err) => {
    if (err) {
        console.error('Database connection failed:', err);
        return;
    }
    console.log('Connected to MySQL database');
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public')));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Session Configuration
app.use(session({
    secret: process.env.SESSION_SECRET || 'default_secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// File Upload Configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, '../uploads'));
    }
});

const upload = multer({ storage: storage });

// Middleware to check if user is logged in
function isAuthenticated(req, res, next) {
    if (req.session.user) {
        return next();
    }
    res.redirect('/login.html');
}

// Middleware to check user role
function checkRole(role) {
    return (req, res, next) => {
        if (req.session.user && req.session.user.role === role) {
            return next();
        }
        res.redirect('/login.html');
    };
}

// Authentication Routes
app.post('/api/login', (req, res) => {
    const { email, password, role } = req.body;

    let query, table;

    if (role === 'student') {
        query = 'SELECT * FROM student WHERE roll_no = ?';
        table = 'student';
    } else if (role === 'department') {
        query = 'SELECT * FROM department WHERE email = ?';
        table = 'department';
    } else {
        return res.status(400).json({ message: 'Invalid role' });
    }

    db.query(query, [email], (err, results) => {
        if (err) {
            return res.status(500).json({ message: 'Database error' });
        }

        if (results.length === 0) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const user = results[0];

        // Password comparison - handle different password types
        if (role === 'department') {
            // Department passwords are stored as plain text
            console.log('Department login attempt for email:', email);
            console.log('Provided password:', password);
            console.log('Stored password:', user.password);
            console.log('Password match:', password === user.password);

            if (password !== user.password) {
                console.log('❌ Password mismatch - returning 401');
                return res.status(401).json({ message: 'Invalid credentials' });
            }
        } else {
            // Student passwords are hashed with bcrypt
            bcrypt.compare(password, user.password, (err, isValid) => {
                if (err) {
                    return res.status(500).json({ message: 'Authentication error' });
                }

                if (!isValid) {
                    return res.status(401).json({ message: 'Invalid credentials' });
                }

                // Set session and return response
                req.session.user = {
                    id: user.dept_id || user.roll_no,
                    email: user.email,
                    role: role,
                    name: user.dept_name || `${user.first_name} ${user.last_name}`
                };

                res.json({
                    message: 'Login successful',
                    user: req.session.user,
                    profileCompleted: user.profile_completed || false,
                    redirect: role === 'student' ? '/student/dashboard.html' : '/department/dashboard.html'
                });
            });
            return; // Return early to avoid duplicate response
        }

        // Set session
        req.session.user = {
            id: user.dept_id || user.roll_no,
            email: user.email,
            role: role,
            name: user.dept_name || `${user.first_name} ${user.last_name}`
        };

        res.json({
            message: 'Login successful',
            user: req.session.user,
            profileCompleted: true, // Department users don't need profile completion
            redirect: role === 'student' ? '/student/dashboard.html' : '/department/dashboard.html'
        });
    });
});

// Student Registration
app.post('/api/student/register', (req, res) => {
    console.log('=== Registration Request Received ===');
    console.log('Request body:', req.body);
    console.log('Content-Type:', req.get('Content-Type'));

    const { roll_no, first_name, last_name, email, password, phone, gender, date_of_birth } = req.body;

    // Basic validation
    if (!roll_no || !first_name || !last_name || !email || !password) {
        console.log('Validation failed - missing fields');
        return res.status(400).json({ message: 'Missing required fields' });
    }

    console.log('Validation passed for:', roll_no, email);

    // Check if student already exists
    db.query('SELECT * FROM student WHERE roll_no = ? OR email = ?', [roll_no, email], (err, results) => {
        if (err) {
            console.error('Database error checking existing student:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        console.log('Existing student check results:', results.length);

        if (results.length > 0) {
            console.log('Student already exists');
            return res.status(400).json({ message: 'Student already exists' });
        }

        // Hash password
        bcrypt.hash(password, 12, (err, hashedPassword) => {
            if (err) {
                console.error('Password hashing error:', err);
                return res.status(500).json({ message: 'Error hashing password' });
            }

            console.log('Password hashed successfully');

            // Insert student with default values for missing fields
            const insertQuery = `
                INSERT INTO student (
                    roll_no, first_name, last_name, email, password, phone, gender, date_of_birth,
                    ssc_percentage, ssc_year, ssc_board, hsc_percentage, hsc_year, hsc_board,
                    graduation_cgpa, graduation_year, graduation_branch, backlogs, skills, strengths, weaknesses, projects,
                    address_line1, address_line2, city, state, pincode, profile_completed, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 
                        0, NULL, NULL, 0, NULL, NULL, 
                        0, NULL, NULL, 0, NULL, NULL, NULL, NULL,
                        NULL, NULL, NULL, NULL, NULL, FALSE, CURRENT_TIMESTAMP)
            `;

            const values = [
                roll_no, first_name, last_name, email, hashedPassword, phone, gender, date_of_birth
            ];

            console.log('Executing INSERT query...');

            db.query(insertQuery, values, (err, result) => {
                if (err) {
                    console.error('Registration error:', err);
                    console.error('SQL Error:', err.sql);
                    console.error('SQL Message:', err.sqlMessage);
                    return res.status(500).json({ message: 'Registration failed: ' + err.message });
                }

                console.log('Student registered successfully:', roll_no);
                res.json({ message: 'Registration successful' });
            });
        });
    });
});

// Get Student Profile
app.get('/api/student/profile', isAuthenticated, checkRole('student'), (req, res) => {
    const roll_no = req.session.user.id;

    const query = 'SELECT roll_no, first_name, last_name, email, phone, gender, date_of_birth, ssc_percentage, ssc_year, ssc_board, hsc_percentage, hsc_year, hsc_board, graduation_cgpa, graduation_year, graduation_branch, graduation_degree, graduation_course, backlogs, pg_semester1_cgpa, pg_semester2_cgpa, pg_backlogs, pg_degree, pg_course, skills, strengths, weaknesses, projects, address_line1, address_line2, city, state, pincode, profile_photo, cv_path, profile_completed, email_verified FROM student WHERE roll_no = ?';
    db.query(query, [roll_no], (err, results) => {
        if (err) {
            console.error('Database error in student profile GET:', err);
            console.error('Roll no:', roll_no);
            return res.status(500).json({ message: 'Database error' });
        }

        if (results.length === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }

        res.json(results[0]);
    });
});

// Update Student Profile
app.put('/api/student/profile', isAuthenticated, checkRole('student'), upload.single('cv'), (req, res) => {
    const roll_no = req.session.user.id;

    // For FormData, we need to handle differently
    const updateFields = [];
    const updateValues = [];

    // Check each field from req.body
    if (req.body.first_name) {
        updateFields.push('first_name = ?');
        updateValues.push(req.body.first_name);
    }
    if (req.body.last_name) {
        updateFields.push('last_name = ?');
        updateValues.push(req.body.last_name);
    }
    if (req.body.email) {
        // Only reset email verification if the email address actually changes
        const newEmail = req.body.email.trim();
        const oldEmail = req.session.user.email ? req.session.user.email.trim() : '';

        updateFields.push('email = ?');
        updateValues.push(newEmail);

        if (newEmail !== oldEmail) {
            updateFields.push('email_verified = ?');
            updateValues.push(0);
            // Also update session to reflect unverified state if changed
            req.session.user.email_verified = 0;
            req.session.user.email = newEmail;
        }
    }
    if (req.body.phone) {
        updateFields.push('phone = ?');
        updateValues.push(req.body.phone);
    }
    if (req.body.gender) {
        updateFields.push('gender = ?');
        updateValues.push(req.body.gender);
    }
    if (req.body.date_of_birth) {
        updateFields.push('date_of_birth = ?');
        updateValues.push(req.body.date_of_birth);
    }
    if (req.body.ssc_percentage) {
        updateFields.push('ssc_percentage = ?');
        updateValues.push(req.body.ssc_percentage);
    }
    if (req.body.ssc_year) {
        updateFields.push('ssc_year = ?');
        updateValues.push(req.body.ssc_year);
    }
    if (req.body.ssc_board) {
        updateFields.push('ssc_board = ?');
        updateValues.push(req.body.ssc_board);
    }
    if (req.body.hsc_percentage) {
        updateFields.push('hsc_percentage = ?');
        updateValues.push(req.body.hsc_percentage);
    }
    if (req.body.hsc_year) {
        updateFields.push('hsc_year = ?');
        updateValues.push(req.body.hsc_year);
    }
    if (req.body.hsc_board) {
        updateFields.push('hsc_board = ?');
        updateValues.push(req.body.hsc_board);
    }
    if (req.body.graduation_cgpa) {
        updateFields.push('graduation_cgpa = ?');
        updateValues.push(req.body.graduation_cgpa);
    }
    if (req.body.graduation_year) {
        updateFields.push('graduation_year = ?');
        updateValues.push(req.body.graduation_year);
    }
    if (req.body.graduation_branch) {
        updateFields.push('graduation_branch = ?');
        updateValues.push(req.body.graduation_branch);
    }
    if (req.body.backlogs) {
        updateFields.push('backlogs = ?');
        updateValues.push(req.body.backlogs);
    }
    if (req.body.graduation_degree) {
        updateFields.push('graduation_degree = ?');
        updateValues.push(req.body.graduation_degree);
    }
    if (req.body.graduation_course) {
        updateFields.push('graduation_course = ?');
        updateValues.push(req.body.graduation_course);
    }
    if (req.body.pg_semester1_cgpa) {
        updateFields.push('pg_semester1_cgpa = ?');
        updateValues.push(req.body.pg_semester1_cgpa);
    }
    if (req.body.pg_semester2_cgpa) {
        updateFields.push('pg_semester2_cgpa = ?');
        updateValues.push(req.body.pg_semester2_cgpa);
    }
    if (req.body.pg_backlogs) {
        updateFields.push('pg_backlogs = ?');
        updateValues.push(req.body.pg_backlogs);
    }
    if (req.body.pg_degree) {
        updateFields.push('pg_degree = ?');
        updateValues.push(req.body.pg_degree);
    }
    if (req.body.pg_course) {
        updateFields.push('pg_course = ?');
        updateValues.push(req.body.pg_course);
    }
    if (req.body.skills) {
        updateFields.push('skills = ?');
        updateValues.push(req.body.skills);
    }
    if (req.body.strengths) {
        updateFields.push('strengths = ?');
        updateValues.push(req.body.strengths);
    }
    if (req.body.weaknesses) {
        updateFields.push('weaknesses = ?');
        updateValues.push(req.body.weaknesses);
    }
    if (req.body.projects) {
        updateFields.push('projects = ?');
        updateValues.push(req.body.projects);
    }
    if (req.body.address_line1) {
        updateFields.push('address_line1 = ?');
        updateValues.push(req.body.address_line1);
    }
    if (req.body.address_line2) {
        updateFields.push('address_line2 = ?');
        updateValues.push(req.body.address_line2);
    }
    if (req.body.city) {
        updateFields.push('city = ?');
        updateValues.push(req.body.city);
    }
    if (req.body.state) {
        updateFields.push('state = ?');
        updateValues.push(req.body.state);
    }
    if (req.body.pincode) {
        updateFields.push('pincode = ?');
        updateValues.push(req.body.pincode);
    }

    if (req.file && req.file.filename) {
        updateFields.push('cv_path = ?');
        updateValues.push(req.file.filename);
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP');

    if (updateFields.length === 0) {
        return res.status(400).json({ message: 'No fields to update' });
    }

    // Check email verification before saving profile
    const checkQuery = 'SELECT email_verified FROM student WHERE roll_no = ?';
    db.query(checkQuery, [roll_no], (err, results) => {
        if (err || results.length === 0) {
            return res.status(500).json({ message: 'Database error' });
        }

        // If not verified, only allow update if user is NOT trying to change sensitive fields?
        // Actually, user requested to make real verification, so we enforce it for SAVE.
        if (!results[0].email_verified) {
            return res.status(403).json({
                message: 'Please verify your email address before saving your profile details.',
                needsVerification: true
            });
        }

        const query = `UPDATE student SET ${updateFields.join(', ')} WHERE roll_no = ?`;

        db.query(query, updateValues.concat([roll_no]), (err, result) => {
            if (err) {
                console.error('Database error in profile update:', err);
                console.error('Query:', query);
                console.error('Values:', updateValues.concat([roll_no]));
                return res.status(500).json({ message: 'Database error', error: err.message });
            }

            if (result.affectedRows === 0) {
                return res.status(404).json({ message: 'Student not found' });
            }

            res.json({ message: 'Profile updated successfully' });
        });
    });
});
// Send OTP for Email Verification
app.post('/api/student/send-otp', isAuthenticated, checkRole('student'), (req, res) => {
    const roll_no = req.session.user.id;
    const email = req.body.email || req.session.user.email;

    if (!email) {
        return res.status(400).json({ message: 'Email address is required' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiry = new Date(Date.now() + 10 * 60 * 1000);

    if (!process.env.SMTP_USER || process.env.SMTP_USER === 'your-email@gmail.com') {
        console.warn('--- SMTP NOT CONFIGURED ---');
        console.warn('OTP for', email, 'is:', otp);
        return res.status(500).json({
            message: 'SMTP settings are not configured. Please update SMTP_USER and SMTP_PASS in your .env file.',
            debugOtp: otp
        });
    }

    const verifiedCheck = 'SELECT email, email_verified FROM student WHERE roll_no = ?';
    db.query(verifiedCheck, [roll_no], (err, results) => {
        if (err) return res.status(500).json({ message: 'Database error' });

        if (results.length > 0 && results[0].email_verified && email === results[0].email) {
            return res.status(200).json({ message: 'Email is already verified', alreadyVerified: true });
        }

        const query = 'UPDATE student SET email_otp = ?, email_otp_expiry = ? WHERE roll_no = ?';
        db.query(query, [otp, expiry, roll_no], (err) => {
            if (err) {
                console.error('Error saving OTP:', err);
                return res.status(500).json({ message: 'Database error' });
            }

            // Store the email being verified in session
            req.session.pending_email = email;

            const mailOptions = {
                from: `"TPO CELL - Verification" <${process.env.SMTP_USER}>`,
                to: email,
                subject: 'Email Verification OTP - TPO CELL ERP',
                html: `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
                        <div style="text-align: center; margin-bottom: 20px;">
                            <h2 style="color: #667eea; margin: 0;">TPO CELL ERP System</h2>
                            <p style="color: #666; font-size: 14px;">Professional Training & Placement Cell</p>
                        </div>
                        <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
                        <div style="padding: 20px; background-color: #f9fafb; border-radius: 8px;">
                            <p style="margin-top: 0;">Hello,</p>
                            <p>A request was made to verify your email address. Below is your 6-digit verification code:</p>
                            <div style="text-align: center; margin: 30px 0;">
                                <span style="font-size: 36px; font-weight: bold; color: #764ba2; letter-spacing: 12px; padding: 10px 20px; border: 2px dashed #764ba2; border-radius: 5px;">${otp}</span>
                            </div>
                            <p>This code is valid for <strong>10 minutes</strong>. For security reasons, please do not share this OTP with anyone.</p>
                        </div>
                        <div style="margin-top: 20px; text-align: center; font-size: 12px; color: #888;">
                            <p>This is an automated email sent by the TPO CELL System. Please do not reply to this message.</p>
                            <p>&copy; 2026 TPO CELL - All Rights Reserved</p>
                        </div>
                    </div>
                `
            };

            transporter.sendMail(mailOptions, (error, info) => {
                if (error) {
                    console.error('Error sending email:', error);
                    console.log('DEBUG (OTP):', otp);
                    return res.status(500).json({
                        message: 'Failed to send verification email. Please contact the administrator or check your SMTP settings locally.'
                    });
                }
                res.json({ message: 'OTP sent successfully to your email' });
            });
        });
    });
});

// Verify OTP
app.post('/api/student/verify-otp', isAuthenticated, checkRole('student'), (req, res) => {
    const { otp } = req.body;
    const roll_no = req.session.user.id;

    if (!otp) {
        return res.status(400).json({ message: 'OTP is required' });
    }

    const query = 'SELECT email_otp, email_otp_expiry FROM student WHERE roll_no = ?';
    db.query(query, [roll_no], (err, results) => {
        if (err || results.length === 0) {
            return res.status(500).json({ message: 'Database error' });
        }

        const { email_otp, email_otp_expiry } = results[0];

        if (email_otp !== otp) {
            return res.status(400).json({ message: 'Invalid OTP' });
        }

        if (new Date() > new Date(email_otp_expiry)) {
            return res.status(400).json({ message: 'OTP has expired' });
        }

        // Use the email that was actually verified from the session
        const verifiedEmail = req.session.pending_email;

        let updateQuery = 'UPDATE student SET email_verified = 1, email_otp = NULL, email_otp_expiry = NULL WHERE roll_no = ?';
        let queryParams = [roll_no];

        // If we know which email was verified, update it in the DB immediately
        if (verifiedEmail) {
            updateQuery = 'UPDATE student SET email = ?, email_verified = 1, email_otp = NULL, email_otp_expiry = NULL WHERE roll_no = ?';
            queryParams = [verifiedEmail, roll_no];
        }

        db.query(updateQuery, queryParams, (err) => {
            if (err) {
                console.error('Error updating verification status:', err);
                return res.status(500).json({ message: 'Error updating verification status' });
            }
            // Update session so subsequent API calls know it's verified
            if (req.session.user) {
                req.session.user.email_verified = 1;

                // Also update the session email to the one that was just verified
                if (verifiedEmail) {
                    req.session.user.email = verifiedEmail;
                    delete req.session.pending_email;
                }
            }
            res.json({ message: 'Email verified successfully', success: true });
        });
    });
});

// Upload Profile Photo
app.post('/api/student/upload-profile-photo', isAuthenticated, checkRole('student'), upload.single('profile_photo'), (req, res) => {
    const roll_no = req.session.user.id;

    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
    }

    // Simple validation
    if (!req.file.mimetype.startsWith('image/')) {
        return res.status(400).json({ message: 'Please upload an image file' });
    }

    const profile_photo_path = req.file.filename;

    // Update student profile with photo path
    const query = 'UPDATE student SET profile_photo = ? WHERE roll_no = ?';

    db.query(query, [profile_photo_path, roll_no], (err, result) => {
        if (err) {
            console.error('Database error updating profile photo:', err);
            return res.status(500).json({ message: 'Error updating profile photo' });
        }

        console.log('Profile photo updated successfully');
        res.json({
            success: true,
            message: 'Profile photo uploaded successfully',
            profile_photo: profile_photo_path
        });
    });
});

// Get Scheduled Companies for Students
app.get('/api/student/companies', isAuthenticated, checkRole('student'), async (req, res) => {
    const roll_no = req.session.user.id;

    try {
        // Get student data for eligibility check
        const [students] = await db.promise().query('SELECT * FROM student WHERE roll_no = ?', [roll_no]);
        if (students.length === 0) return res.status(404).json({ message: 'Student not found' });
        const student = students[0];

        const query = `
            SELECT coll.collaborate_id, coll.drive_date, coll.last_date_to_apply, 
                   coll.job_role, coll.package_lpa, coll.stipend, coll.venue,
                   coll.ssc_min_percentage, coll.hsc_min_percentage, coll.cgpa_min, coll.max_backlogs,
                   comp.company_name, comp.address as company_address
            FROM collaborate coll
            JOIN company comp ON coll.company_id = comp.company_id
            ORDER BY coll.drive_date DESC
        `;

        const [drives] = await db.promise().query(query);

        // Process drives and check eligibility
        const results = drives.map(drive => {
            const minSsc = drive.ssc_min_percentage || 0;
            const minHsc = drive.hsc_min_percentage || 0;
            const minCgpa = drive.cgpa_min || 0;
            const maxBacklogs = drive.max_backlogs === null ? 99 : drive.max_backlogs;

            let ineligibilityReason = [];
            if (student.ssc_percentage < minSsc) ineligibilityReason.push(`SSC% < ${minSsc}`);
            if (student.hsc_percentage < minHsc) ineligibilityReason.push(`HSC% < ${minHsc}`);
            if (student.graduation_cgpa < minCgpa) ineligibilityReason.push(`CGPA < ${minCgpa}`);
            if (student.backlogs > maxBacklogs) ineligibilityReason.push(`Backlogs > ${maxBacklogs}`);

            return {
                ...drive,
                is_eligible: ineligibilityReason.length === 0,
                ineligibility_reason: ineligibilityReason.join(', ')
            };
        });

        res.json(results);

    } catch (error) {
        console.error('Database error in student companies:', error);
        res.status(500).json({ message: 'Database error' });
    }
});

// Get Student Applications
app.get('/api/student/applications', isAuthenticated, checkRole('student'), (req, res) => {
    const roll_no = req.session.user.id;

    const query = `
        SELECT g.*, c.company_name, coll.job_role, coll.drive_date
        FROM give g
        JOIN collaborate coll ON g.collaborate_id = coll.collaborate_id
        JOIN company c ON coll.company_id = c.company_id
        WHERE g.roll_no = ?
        ORDER BY g.application_date DESC
    `;

    db.query(query, [roll_no], (err, results) => {
        if (err) {
            console.error('Error fetching student applications:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        res.json(results);
    });
});

// Get Notices for Students
app.get('/api/student/notices', isAuthenticated, checkRole('student'), (req, res) => {
    const query = `
        SELECT * FROM notice 
        WHERE (visibility_date IS NULL OR visibility_date <= CURDATE()) 
        AND (expiry_date IS NULL OR expiry_date >= CURDATE())
        ORDER BY created_at DESC
    `;

    db.query(query, (err, results) => {
        if (err) {
            return res.status(500).json({ message: 'Database error' });
        }

        res.json(results);
    });
});

// Mark Student Profile as Completed
app.post('/api/student/complete-profile', isAuthenticated, checkRole('student'), (req, res) => {
    const roll_no = req.session.user.id;

    const updateQuery = 'UPDATE student SET profile_completed = TRUE WHERE roll_no = ?';

    db.query(updateQuery, [roll_no], (err, result) => {
        if (err) {
            console.error('Error updating profile completion:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }

        console.log('Student profile marked as completed:', roll_no);
        res.json({ message: 'Profile marked as completed successfully' });
    });
});

// Student Auto-Application
app.post('/api/student/auto-apply', isAuthenticated, checkRole('student'), async (req, res) => {
    const roll_no = req.session.user.id;

    try {
        // Get student profile
        const [students] = await db.promise().query('SELECT * FROM student WHERE roll_no = ?', [roll_no]);
        if (students.length === 0) return res.status(404).json({ message: 'Student not found' });

        const student = students[0];
        if (!student.profile_completed) return res.status(400).json({ message: 'Please complete your profile first' });

        // Get all available drives
        const [drives] = await db.promise().query(`
            SELECT coll.*, comp.company_name
            FROM collaborate coll
            JOIN company comp ON coll.company_id = comp.company_id
            WHERE coll.last_date_to_apply >= CURDATE()
            ORDER BY coll.drive_date ASC
        `);

        let applicationsCreated = 0;
        let applicationsSkipped = 0;
        let ineligibleCount = 0;

        for (const drive of drives) {
            // Check eligibility (handle nulls safely)
            const minSsc = drive.ssc_min_percentage || 0;
            const minHsc = drive.hsc_min_percentage || 0;
            const minCgpa = drive.cgpa_min || 0;
            const maxBacklogs = drive.max_backlogs === null ? 99 : drive.max_backlogs;

            if (student.ssc_percentage < minSsc ||
                student.hsc_percentage < minHsc ||
                student.graduation_cgpa < minCgpa ||
                student.backlogs > maxBacklogs) {
                ineligibleCount++;
                continue;
            }

            // Check if already applied
            const [existing] = await db.promise().query(
                'SELECT * FROM give WHERE roll_no = ? AND collaborate_id = ?',
                [roll_no, drive.collaborate_id]
            );

            if (existing.length > 0) {
                applicationsSkipped++;
                continue;
            }

            // Create application
            await db.promise().query(`
                INSERT INTO give (
                    roll_no, collaborate_id, aptitude_status, technical_status, hr_status,
                    application_date
                ) VALUES (?, ?, 'Applied', 'Pending', 'Pending', NOW())
            `, [roll_no, drive.collaborate_id]);

            applicationsCreated++;
        }

        res.json({
            message: 'Auto-application process completed',
            total_available_drives: drives.length,
            applications_created: applicationsCreated,
            already_applied: applicationsSkipped,
            ineligible_drives: ineligibleCount
        });

    } catch (error) {
        console.error('Auto-apply error:', error);
        res.status(500).json({ message: 'Server error during auto-apply' });
    }
});

// Department Dashboard API
app.get('/api/department/dashboard', isAuthenticated, checkRole('department'), (req, res) => {
    const queries = [
        'SELECT COUNT(*) as totalStudents FROM student',
        'SELECT COUNT(DISTINCT roll_no) as placedStudents FROM place_stud',
        'SELECT COUNT(*) as upcomingDrives FROM collaborate WHERE drive_date >= CURDATE()',
        'SELECT COUNT(*) as activeNotices FROM notice WHERE expiry_date >= CURDATE()'
    ];

    Promise.all(queries.map(query =>
        new Promise((resolve, reject) => {
            db.query(query, (err, results) => {
                if (err) reject(err);
                else resolve(results[0]);
            });
        })
    )).then(([totalStudents, placedStudents, upcomingDrives, activeNotices]) => {
        res.json({
            totalStudents: totalStudents.totalStudents,
            placedStudents: placedStudents.placedStudents,
            upcomingDrives: upcomingDrives.upcomingDrives,
            activeNotices: activeNotices.activeNotices
        });
    }).catch(err => {
        console.error('Dashboard API error:', err);
        res.status(500).json({ message: 'Database error' });
    });
});

// Get All Scheduled Drives for Department
// Get All Scheduled Drives for Department
app.get('/api/department/scheduled-drives', isAuthenticated, checkRole('department'), (req, res) => {
    const query = `
        SELECT 
            coll.*,
            c.company_name,
            c.address,
            c.website
        FROM collaborate coll
        JOIN company c ON coll.company_id = c.company_id
        ORDER BY coll.drive_date DESC
    `;

    db.query(query, (err, results) => {
        if (err) {
            console.error('Database error in scheduled drives:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        res.json(results);
    });
});


// Department Drives API (for schedule management)
app.get('/api/department/drives', isAuthenticated, checkRole('department'), (req, res) => {
    const query = `
        SELECT 
            coll.*, 
            c.company_name,
            c.address,
            c.website
        FROM collaborate coll
        JOIN company c ON coll.company_id = c.company_id
        ORDER BY coll.drive_date DESC
    `;

    db.query(query, (err, results) => {
        if (err) {
            console.error('Database error in department drives:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        res.json(results);
    });
});

// Schedule New Drive API
app.post('/api/department/schedule', isAuthenticated, checkRole('department'), (req, res) => {
    console.log('=== Schedule Drive API called ===');
    const {
        company_id, academic_year, job_role, job_description,
        eligibility_criteria, ssc_min_percentage, hsc_min_percentage,
        cgpa_min, max_backlogs, package_lpa, stipend,
        drive_date, last_date_to_apply, venue
    } = req.body;

    const dept_id = req.session.user.id;

    if (!company_id || !academic_year || !job_role || !drive_date || !last_date_to_apply) {
        return res.status(400).json({ message: 'Please fill all required fields' });
    }

    const query = `
        INSERT INTO collaborate (
            company_id, dept_id, academic_year, job_role, job_description,
            eligibility_criteria, ssc_min_percentage, hsc_min_percentage,
            cgpa_min, max_backlogs, package_lpa, stipend,
            drive_date, last_date_to_apply, venue, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    `;

    const values = [
        company_id, dept_id, academic_year, job_role, job_description,
        eligibility_criteria, ssc_min_percentage || null, hsc_min_percentage || null,
        cgpa_min || null, max_backlogs || 0, package_lpa || null, stipend || null,
        drive_date, last_date_to_apply, venue || 'College Campus'
    ];

    db.query(query, values, (err, result) => {
        if (err) {
            console.error('Database error scheduling drive:', err);
            return res.status(500).json({ message: 'Database error', error: err.message });
        }

        res.status(201).json({
            message: 'Drive scheduled successfully',
            collaborate_id: result.insertId
        });
    });
});


// Department Notices API (for notice management)
app.get('/api/department/notices', isAuthenticated, checkRole('department'), (req, res) => {
    console.log('Department notices API called');
    const query = `
        SELECT n.*, 
               (SELECT COUNT(*) FROM give WHERE notice_id = n.notice_id) as application_count
        FROM notice n
        ORDER BY n.created_at DESC
    `;

    db.query(query, (err, results) => {
        if (err) {
            console.error('Database error in department notices:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        console.log('Department notices results:', results);
        res.json(results);
    });
});

// Department Notice Create API
app.post('/api/department/notice', isAuthenticated, checkRole('department'), (req, res) => {
    const { title, content, notice_type, expiry_date } = req.body;

    if (!title || !content) {
        return res.status(400).json({ message: 'Title and content are required' });
    }

    const query = `
        INSERT INTO notice (title, content, notice_type, expiry_date, created_at)
        VALUES (?, ?, ?, ?, ?, NOW())
    `;

    db.query(query, [title, content, notice_type, expiry_date], (err, result) => {
        if (err) {
            console.error('Database error creating notice:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        res.json({
            message: 'Notice created successfully',
            notice_id: result.insertId
        });
    });
});

// Department Notice Update API
app.put('/api/department/notice/:id', isAuthenticated, checkRole('department'), (req, res) => {
    const { title, content, notice_type, expiry_date } = req.body;
    const noticeId = req.params.id;

    if (!title || !content) {
        return res.status(400).json({ message: 'Title and content are required' });
    }

    const query = `
        UPDATE notice 
        SET title = ?, content = ?, notice_type = ?, expiry_date = ?, updated_at = NOW()
        WHERE notice_id = ?
    `;

    db.query(query, [title, content, notice_type, expiry_date, noticeId], (err, result) => {
        if (err) {
            console.error('Database error updating notice:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        res.json({
            message: 'Notice updated successfully'
        });
    });
});

// Department Notice Delete API
app.delete('/api/department/notice/:id', isAuthenticated, checkRole('department'), (req, res) => {
    const noticeId = req.params.id;

    const query = 'DELETE FROM notice WHERE notice_id = ?';

    db.query(query, [noticeId], (err, result) => {
        if (err) {
            console.error('Database error deleting notice:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        res.json({
            message: 'Notice deleted successfully'
        });
    });
});

// Department Company Create API
app.post('/api/department/company', isAuthenticated, checkRole('department'), (req, res) => {
    console.log('Company create API called');
    console.log('Request body:', req.body);

    const { company_name, hr_name, hr_email, hr_phone, job_description, address, website } = req.body;

    console.log('Extracted data:', {
        company_name,
        hr_name,
        hr_email,
        hr_phone,
        job_description,
        address,
        website
    });

    if (!company_name) {
        console.log('Company name validation failed');
        return res.status(400).json({ message: 'Company name is required' });
    }

    const query = `
        INSERT INTO company (company_name, hr_name, hr_email, hr_phone, description, address, website, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
    `;

    const values = [company_name, hr_name, hr_email, hr_phone, job_description, address, website];
    console.log('Query values:', values);

    db.query(query, values, (err, result) => {
        if (err) {
            console.error('Database error creating company:', err);
            console.error('SQL Error:', err.sql);
            console.error('SQL Message:', err.sqlMessage);
            return res.status(500).json({ message: 'Database error', error: err.message });
        }

        console.log('Company created successfully, ID:', result.insertId);
        res.json({
            message: 'Company created successfully',
            company_id: result.insertId
        });
    });
});

// Department Company Get Single API
app.get('/api/department/company/:id', isAuthenticated, checkRole('department'), (req, res) => {
    const companyId = req.params.id;
    console.log('Company get API called with ID:', companyId);

    const query = 'SELECT * FROM company WHERE company_id = ?';

    db.query(query, [companyId], (err, results) => {
        if (err) {
            console.error('Database error getting company:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        console.log('Company query results:', results);

        if (results.length === 0) {
            console.log('Company not found');
            return res.status(404).json({ message: 'Company not found' });
        }

        console.log('Returning company data:', results[0]);
        res.json(results[0]);
    });
});

// Department Company Update API
app.put('/api/department/company/:id', isAuthenticated, checkRole('department'), (req, res) => {
    console.log('=== Company Update API called ===');
    console.log('Company ID from params:', req.params.id);
    console.log('Request body:', req.body);
    console.log('Request method:', req.method);
    console.log('Request URL:', req.originalUrl);

    const companyId = req.params.id;
    const { company_name, hr_name, hr_email, hr_phone, description, address, website } = req.body;

    console.log('Extracted data:', {
        company_name,
        hr_name,
        hr_email,
        hr_phone,
        description,
        address,
        website,
        companyId
    });

    if (!company_name) {
        console.log('Company name validation failed');
        return res.status(400).json({ message: 'Company name is required' });
    }

    // First, let's check if the company exists
    const checkQuery = 'SELECT * FROM company WHERE company_id = ?';
    db.query(checkQuery, [companyId], (err, checkResults) => {
        if (err) {
            console.error('Error checking company:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        console.log('Company exists check:', checkResults);

        if (checkResults.length === 0) {
            console.log('Company not found for ID:', companyId);
            return res.status(404).json({ message: 'Company not found' });
        }

        // Now update the company
        const updateQuery = `
            UPDATE company 
            SET company_name = ?, hr_name = ?, hr_email = ?, hr_phone = ?, description = ?, address = ?, website = ?, updated_at = NOW()
            WHERE company_id = ?
        `;

        const values = [company_name, hr_name, hr_email, hr_phone, description, address, website, companyId];
        console.log('Update query:', updateQuery);
        console.log('Update values:', values);

        db.query(updateQuery, values, (err, result) => {
            if (err) {
                console.error('Database error updating company:', err);
                console.error('SQL Error:', err.sql);
                console.error('SQL Message:', err.sqlMessage);
                return res.status(500).json({ message: 'Database error', error: err.message });
            }

            console.log('Update result:', result);
            console.log('Affected rows:', result.affectedRows);

            // Verify the update by selecting the updated company
            const verifyQuery = 'SELECT * FROM company WHERE company_id = ?';
            db.query(verifyQuery, [companyId], (err, verifyResults) => {
                if (err) {
                    console.error('Error verifying update:', err);
                } else {
                    console.log('Updated company verification:', verifyResults);
                }

                res.json({
                    message: 'Company updated successfully'
                });
            });
        });
    });
});

// Department Company Delete API
app.delete('/api/department/company/:id', isAuthenticated, checkRole('department'), (req, res) => {
    const companyId = req.params.id;

    const query = 'DELETE FROM company WHERE company_id = ?';

    db.query(query, [companyId], (err, result) => {
        if (err) {
            console.error('Database error deleting company:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        res.json({
            message: 'Company deleted successfully'
        });
    });
});

// Department Companies List API
app.get('/api/department/companies', isAuthenticated, checkRole('department'), (req, res) => {
    console.log('=== Companies List API called ===');

    const query = 'SELECT * FROM company ORDER BY company_id DESC';

    db.query(query, (err, results) => {
        if (err) {
            console.error('Database error fetching companies:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        console.log('Companies query results:', results);
        console.log('Number of companies:', results.length);

        res.json(results);
    });
});

// Department Drive Get Single API
app.get('/api/department/drive/:id', isAuthenticated, checkRole('department'), (req, res) => {
    const driveId = req.params.id;
    const query = `
        SELECT coll.*, c.company_name
        FROM collaborate coll
        JOIN company c ON coll.company_id = c.company_id
        WHERE coll.collaborate_id = ?
    `;

    db.query(query, [driveId], (err, results) => {
        if (err) {
            console.error('Database error getting drive:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        if (results.length === 0) {
            return res.status(404).json({ message: 'Drive not found' });
        }

        res.json(results[0]);
    });
});

// Department Drive Update API
app.put('/api/department/drive/:id', isAuthenticated, checkRole('department'), (req, res) => {
    const driveId = req.params.id;
    const { company_id, job_role, package_lpa, stipend, venue, ssc_min_percentage, hsc_min_percentage, cgpa_min, max_backlogs, drive_date, last_date_to_apply } = req.body;

    if (!company_id || !job_role) {
        return res.status(400).json({ message: 'Company and job role are required' });
    }

    const query = `
        UPDATE collaborate 
        SET company_id = ?, job_role = ?, package_lpa = ?, stipend = ?, venue = ?, 
            ssc_min_percentage = ?, hsc_min_percentage = ?, cgpa_min = ?, max_backlogs = ?, 
            drive_date = ?, last_date_to_apply = ?, updated_at = NOW()
        WHERE collaborate_id = ?
    `;

    db.query(query, [company_id, job_role, package_lpa, stipend, venue, ssc_min_percentage, hsc_min_percentage, cgpa_min, max_backlogs, drive_date, last_date_to_apply, driveId], (err, result) => {
        if (err) {
            console.error('Database error updating drive:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        res.json({
            message: 'Drive updated successfully'
        });
    });
});

// Department Drive Delete API
app.delete('/api/department/drive/:id', isAuthenticated, checkRole('department'), (req, res) => {
    const driveId = req.params.id;

    const query = 'DELETE FROM collaborate WHERE collaborate_id = ?';

    db.query(query, [driveId], (err, result) => {
        if (err) {
            console.error('Database error deleting drive:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        res.json({
            message: 'Drive deleted successfully'
        });
    });
});

// Department Profile API (for authentication check)
app.get('/api/department/profile', isAuthenticated, checkRole('department'), (req, res) => {
    res.json({
        message: 'Department authenticated',
        user: req.session.user
    });
});

// Get All Student Applications for Department
app.get('/api/department/applications', isAuthenticated, checkRole('department'), (req, res) => {
    console.log("=== Department Applications API called ===");

    const query = `
        SELECT g.*, s.first_name, s.last_name, s.email, s.phone,
               s.ssc_percentage, s.ssc_year, s.ssc_board,
               s.hsc_percentage, s.hsc_year, s.hsc_board,
               s.graduation_cgpa, s.graduation_year, s.graduation_branch, s.graduation_degree, s.graduation_course, s.backlogs,
               s.pg_semester1_cgpa, s.pg_semester2_cgpa, s.pg_backlogs, s.pg_degree, s.pg_course,
               c.company_name, coll.job_role, coll.drive_date, coll.last_date_to_apply,
               coll.package_lpa,
               ip.offer_letter_path, ip.placement_date
        FROM give g
        JOIN student s ON g.roll_no = s.roll_no
        JOIN collaborate coll ON g.collaborate_id = coll.collaborate_id
        JOIN company c ON coll.company_id = c.company_id
        LEFT JOIN place_stud ip 
               ON g.roll_no = ip.roll_no 
              AND g.collaborate_id = ip.collaborate_id
        ORDER BY g.application_date DESC
    `;

    console.log("Executing applications query...");

    db.query(query, (err, results) => {
        if (err) {
            console.error("Database error in department applications:", err);
            console.error("SQL Error:", err.sql);
            return res.status(500).json({ message: "Database error", error: err.message });
        }

        console.log("Applications results:", results.length);
        res.json(results);
    });
});


// Test Database Connection
app.get('/api/test-db', (req, res) => {
    db.query('SELECT 1 as test', (err, results) => {
        if (err) {
            return res.status(500).json({ message: 'Database connection failed', error: err.message });
        }
        res.json({ message: 'Database connected successfully', results });
    });
});

// Test Student Companies (No Auth)
app.get('/api/test/student/companies', (req, res) => {
    const query = `
        SELECT coll.*, comp.company_name
            FROM collaborate coll
            JOIN company comp ON coll.company_id = comp.company_id
            ORDER BY coll.drive_date ASC
        `;

    db.query(query, (err, results) => {
        if (err) {
            return res.status(500).json({ message: 'Database error' });
        }

        res.json({
            message: 'Auto-apply test successful',
            available_drives: results.length,
            drives: results
        });
    });
});

// Test Student Notices (No Auth)
app.get('/api/test/student/notices', (req, res) => {
    const query = `
        SELECT * FROM notice 
        WHERE (visibility_date IS NULL OR visibility_date <= CURDATE()) 
        AND (expiry_date IS NULL OR expiry_date >= CURDATE())
        ORDER BY created_at DESC
    `;

    db.query(query, (err, results) => {
        if (err) {
            return res.status(500).json({ message: 'Database error' });
        }

        res.json({
            message: 'Student notices test successful',
            total_notices: results.length,
            notices: results
        });
    });
});

// Serve frontend files
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/login.html'));
});
// UPDATE RESULT
app.put('/api/department/result/:giveId', isAuthenticated, checkRole('department'), (req, res) => {
    const giveId = req.params.giveId;

    const {
        aptitude_status,
        technical_status,
        hr_status,
        final_status
    } = req.body;

    const query = `
        UPDATE give
        SET
            aptitude_status = ?,
            technical_status = ?,
            hr_status = ?,
            final_status = ?,
            updated_at = NOW()
        WHERE give_id = ?
    `;

    db.query(
        query,
        [aptitude_status, technical_status, hr_status, final_status, giveId],
        (err, result) => {
            if (err) {
                console.error("DB UPDATE ERROR:", err);
                return res.status(500).json({ message: "Database update failed" });
            }

            if (result.affectedRows === 0) {
                return res.status(404).json({ message: "Result not found" });
            }

            res.json({ message: "Result updated successfully" });
        }
    );
});

// Student Placement API
app.get('/api/student/placement', async (req, res) => {
    try {
        const rollNo = req.session.roll_no;

        const query = `
            SELECT 
                ps.company_name,
                ps.package_lpa,
                ps.placement_date,
                coll.job_role
            FROM place_stud ps
            LEFT JOIN collaborate coll ON ps.collaborate_id = coll.collaborate_id
            WHERE ps.roll_no = ?
            ORDER BY ps.placement_date DESC
        `;

        db.query(query, [rollNo], (err, results) => {
            if (err) {
                console.error("Placement API Error:", err);
                return res.status(500).json({ error: "Database error" });
            }
            res.json(results);
        });

    } catch (error) {
        console.error("Placement Status Error:", error);
        res.status(500).json({ error: "Server error" });
    }
});

// Student Placement Status API
app.get('/api/placements/status', (req, res) => {
    db.query(
        `SELECT DISTINCT s.roll_no, s.first_name, s.last_name, ps.company_name, ps.package_lpa, 
                ps.placement_date, ps.offer_letter_path, 'Confirmed' as placement_status,
                coll.job_role, c.company_id
         FROM place_stud ps
         JOIN student s ON ps.roll_no = s.roll_no
         LEFT JOIN collaborate coll ON ps.collaborate_id = coll.collaborate_id
         LEFT JOIN company c ON coll.company_id = c.company_id`,
        (err, results) => {
            if (err) {
                console.error("Placement Status Error:", err);
                return res.status(500).json({ error: "Database error" });
            }
            res.json(results);
        }
    );
});

// Get Placement Details API
app.get('/api/placement-details', isAuthenticated, checkRole('department'), (req, res) => {
    const { roll_no, collaborate_id } = req.query;

    if (!roll_no || !collaborate_id) {
        return res.status(400).json({ message: 'Missing required parameters' });
    }

    // Check place_stud table for placement details
    db.query(`
        SELECT ps.*, s.first_name, s.last_name
        FROM place_stud ps
        JOIN student s ON ps.roll_no = s.roll_no
        WHERE ps.roll_no = ? AND ps.collaborate_id = ?
    `, [roll_no, collaborate_id], (err, results) => {
        if (err) {
            console.error('Error getting placement details:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        if (results.length === 0) {
            return res.json({ offer_letter_path: null });
        }

        res.json(results[0]);
    });
});

// Add Offer Letter to Existing Placement
app.post('/api/department/add-offer-letter', isAuthenticated, checkRole('department'), async (req, res) => {
    const multer = require('multer');
    const upload = multer({
        dest: 'uploads/offer-letters/',
        limits: { fileSize: 5 * 1024 * 1024 }
    }).single('offer_letter');

    upload(req, res, async (err) => {
        if (err) {
            console.error('File upload error:', err);
            return res.status(500).json({ message: 'File upload error' });
        }

        const { give_id, roll_no, collaborate_id } = req.body;
        const offerLetterPath = req.file ? req.file.filename : null;

        console.log('Add offer letter request data:', { give_id, roll_no, collaborate_id, offerLetterPath });

        if (!offerLetterPath) {
            return res.status(400).json({ message: 'Missing required file' });
        }

        let updateQuery;
        let queryParams;

        // Method 1: direct update
        if (roll_no && collaborate_id) {
            updateQuery = `
                UPDATE place_stud
                SET offer_letter_path = ?, updated_at = NOW()
                WHERE roll_no = ? AND collaborate_id = ?
            `;
            queryParams = [offerLetterPath, roll_no, collaborate_id];

        } else if (give_id) {
            // Method 2: use give_id
            updateQuery = `
                UPDATE place_stud
                SET offer_letter_path = ?, updated_at = NOW()
                WHERE roll_no = (SELECT roll_no FROM give WHERE give_id = ?)
                AND collaborate_id = (SELECT collaborate_id FROM give WHERE give_id = ?)
            `;
            queryParams = [offerLetterPath, give_id, give_id];

        } else {
            return res.status(400).json({ message: 'Missing roll_no and collaborate_id or give_id' });
        }

        // Execute placement update
        db.query(updateQuery, queryParams, async (err, result) => {
            if (err) {
                console.error('Error updating offer letter:', err);
                return res.status(500).json({ message: 'Database error' });
            }

            if (result.affectedRows === 0) {
                console.log('No placement found for update');
                return res.status(404).json({ message: 'Placement not found' });
            }

            // -------------------------
            // Get student roll number
            // -------------------------
            let studentRollNo = roll_no;

            if (!studentRollNo && give_id) {
                studentRollNo = await new Promise((resolve, reject) => {
                    db.query("SELECT roll_no FROM give WHERE give_id = ?", [give_id], (err, r) => {
                        if (err) reject(err);
                        else resolve(r[0]?.roll_no || null);
                    });
                });
            }

            // -------------------------
            // Mark student as placed
            // -------------------------
            if (studentRollNo) {
                db.query(
                    "UPDATE student SET is_placed = 1 WHERE roll_no = ?",
                    [studentRollNo],
                    (err) => {
                        if (err) {
                            console.error("Error updating student status:", err);
                        } else {
                            console.log(`Student ${studentRollNo} marked as placed`);
                        }
                    }
                );
            }

            console.log("Offer letter updated successfully");
            res.json({ message: "Offer letter uploaded successfully" });
        });
    });
});

// Manual Placement Entry
app.post('/api/department/manual-placement', isAuthenticated, checkRole('department'), (req, res) => {
    console.log('=== Manual Placement Request Received ===');
    console.log('Request body keys:', Object.keys(req.body));
    console.log('Request body:', req.body);
    console.log('Files:', req.file);
    console.log('Content-Type:', req.get('Content-Type'));

    // Handle FormData for file upload
    const multer = require('multer');
    const upload = multer({
        dest: 'uploads/offer-letters/',
        limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
    }).single('offer_letter');

    upload(req, res, (err) => {
        if (err) {
            console.error('File upload error:', err);
            return res.status(500).json({ message: 'File upload error' });
        }

        const { roll_no, collaborate_id, company_name, package_lpa, placement_date } = req.body;
        const offerLetterPath = req.file ? req.file.filename : null;

        console.log('Extracted data:');
        console.log('- Roll No:', roll_no);
        console.log('- Collaborate ID:', collaborate_id);
        console.log('- Company Name:', company_name);
        console.log('- Package LPA:', package_lpa);
        console.log('- Placement Date:', placement_date);
        console.log('- Offer Letter Path:', offerLetterPath);

        // Basic validation
        if (!roll_no || !collaborate_id || !company_name || !package_lpa || !placement_date) {
            console.log('Validation failed - missing fields');
            return res.status(400).json({ message: 'Missing required fields' });
        }

        console.log('Validation passed');

        // Check if student exists
        db.query('SELECT * FROM student WHERE roll_no = ?', [roll_no], (err, studentResults) => {
            if (err) {
                console.error('Error checking student:', err);
                return res.status(500).json({ message: 'Database error' });
            }

            if (studentResults.length === 0) {
                console.log('Student not found');
                return res.status(404).json({ message: 'Student not found' });
            }

            console.log('Student found:', studentResults[0].first_name);

            // Check if placement already exists for this student and company
            db.query('SELECT * FROM place_stud WHERE roll_no = ? AND collaborate_id = ?',
                [roll_no, collaborate_id], (err, existingResults) => {
                    if (err) {
                        console.error('Error checking existing placement:', err);
                        return res.status(500).json({ message: 'Database error' });
                    }

                    console.log('Existing placement check:', existingResults.length);

                    if (existingResults.length > 0) {
                        console.log('Updating existing placement');
                        // Update existing placement
                        const updateQuery = `
                        UPDATE place_stud 
                        SET company_name = ?, package_lpa = ?, placement_date = ?, offer_letter_path = ?
                        WHERE roll_no = ? AND collaborate_id = ?
                    `;

                        db.query(updateQuery, [
                            company_name, package_lpa, placement_date, offerLetterPath,
                            roll_no, collaborate_id
                        ], (err, updateResult) => {
                            if (err) {
                                console.error('Error updating manual placement:', err);
                                console.error('SQL Error:', err.sql);
                                console.error('SQL Message:', err.sqlMessage);
                                return res.status(500).json({ message: 'Database error' });
                            }

                            console.log('Manual placement updated successfully for roll_no:', roll_no);
                            res.json({ message: 'Manual placement updated successfully' });
                        });
                    } else {
                        console.log('Inserting new placement');
                        // Insert new placement
                        const insertPlacementQuery = `
                        INSERT INTO place_stud (roll_no, collaborate_id, company_name, package_lpa, placement_date, offer_letter_path)
                        VALUES (?, ?, ?, ?, ?, ?)
                    `;

                        db.query(insertPlacementQuery, [
                            roll_no, collaborate_id, company_name, package_lpa, placement_date, offerLetterPath
                        ], (err, insertResult) => {
                            if (err) {
                                console.error('Error inserting manual placement:', err);
                                console.error('SQL Error:', err.sql);
                                console.error('SQL Message:', err.sqlMessage);
                                return res.status(500).json({ message: 'Database error' });
                            }

                            console.log('Manual placement inserted successfully for roll_no:', roll_no);
                            console.log('Company:', company_name);
                            console.log('Package LPA:', package_lpa);
                            console.log('Offer letter path:', offerLetterPath);
                            res.json({ message: 'Manual placement saved successfully' });
                        });
                    }
                });
        });
    });
});

// --- Drive Attendance Management APIs ---

// 1. Get drives for attendance selection
app.get('/api/department/drives', isAuthenticated, checkRole('department'), (req, res) => {
    const query = `
        SELECT coll.collaborate_id, c.company_name, coll.job_role, coll.drive_date
        FROM collaborate coll
        JOIN company c ON coll.company_id = c.company_id
        ORDER BY coll.drive_date DESC
    `;
    db.query(query, (err, results) => {
        if (err) {
            console.error('Error fetching drives list:', err);
            return res.status(500).json({ message: 'Database error' });
        }
        res.json(results);
    });
});

// 2. Get attendance for a specific drive
app.get('/api/department/attendance/:driveId', isAuthenticated, checkRole('department'), (req, res) => {
    const driveId = req.params.driveId;

    // Create attendance table if it doesn't exist to prevent ER_NO_SUCH_TABLE
    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS attendance (
            id INT AUTO_INCREMENT PRIMARY KEY,
            roll_no VARCHAR(20) NOT NULL,
            collaborate_id INT NOT NULL,
            attendance_status ENUM('Present', 'Absent', 'Late') DEFAULT 'Present',
            check_in_time TIME,
            check_out_time TIME,
            remarks TEXT,
            UNIQUE KEY unique_attendance (roll_no, collaborate_id),
            FOREIGN KEY (roll_no) REFERENCES student(roll_no) ON DELETE CASCADE,
            FOREIGN KEY (collaborate_id) REFERENCES collaborate(collaborate_id) ON DELETE CASCADE
        )
    `;

    db.query(createTableQuery, (err) => {
        if (err) {
            console.error('Error ensuring attendance table exists:', err);
            // We can continue, the next query will just fail if it really doesn't exist
        }

        // We get all students who applied for this drive (from give table)
        // and left join with attendance records if they exist.
        const query = `
            SELECT 
                s.roll_no, s.first_name, s.last_name,
                COALESCE(a.attendance_status, 'Present') as attendance_status,
                a.check_in_time, a.check_out_time, a.remarks
            FROM give g
            JOIN student s ON g.roll_no = s.roll_no
            LEFT JOIN attendance a ON g.roll_no = a.roll_no AND a.collaborate_id = ?
            WHERE g.collaborate_id = ?
            ORDER BY s.roll_no ASC
        `;

        db.query(query, [driveId, driveId], (err, results) => {
            if (err) {
                console.error('Error fetching attendance:', err);
                return res.status(500).json({ message: 'Database error' });
            }
            res.json(results);
        });
    });
});

// 3. Save attendance
app.post('/api/department/attendance', isAuthenticated, checkRole('department'), (req, res) => {
    const { collaborate_id, students } = req.body;

    if (!collaborate_id || !students || !Array.isArray(students)) {
        return res.status(400).json({ message: 'Invalid data format' });
    }

    // We will do this as multiple inserts/updates
    let completed = 0;
    let hasError = false;

    if (students.length === 0) {
        return res.json({ message: 'No attendance to save' });
    }

    // Create attendance table if it doesn't exist
    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS attendance (
            id INT AUTO_INCREMENT PRIMARY KEY,
            roll_no VARCHAR(20) NOT NULL,
            collaborate_id INT NOT NULL,
            attendance_status ENUM('Present', 'Absent', 'Late') DEFAULT 'Present',
            check_in_time TIME,
            check_out_time TIME,
            remarks TEXT,
            UNIQUE KEY unique_attendance (roll_no, collaborate_id),
            FOREIGN KEY (roll_no) REFERENCES student(roll_no) ON DELETE CASCADE,
            FOREIGN KEY (collaborate_id) REFERENCES collaborate(collaborate_id) ON DELETE CASCADE
        )
    `;

    db.query(createTableQuery, (err) => {
        if (err) {
            console.error('Error creating attendance table:', err);
            return res.status(500).json({ message: 'Database structure error' });
        }

        // Save each student's attendance
        students.forEach(student => {
            const query = `
                INSERT INTO attendance (roll_no, collaborate_id, attendance_status, check_in_time, check_out_time, remarks)
                VALUES (?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE 
                    attendance_status = VALUES(attendance_status),
                    check_in_time = VALUES(check_in_time),
                    check_out_time = VALUES(check_out_time),
                    remarks = VALUES(remarks)
            `;

            db.query(query, [
                student.roll_no,
                collaborate_id,
                student.attendance_status,
                student.check_in_time || null,
                student.check_out_time || null,
                student.remarks || ''
            ], (err) => {
                if (err) {
                    console.error('Error saving attendance for', student.roll_no, err);
                    hasError = true;
                }

                completed++;
                if (completed === students.length) {
                    if (hasError) {
                        return res.status(500).json({ message: 'Some records failed to save' });
                    }
                    res.json({ message: 'Attendance saved successfully' });
                }
            });
        });
    });
});

// 4. Generate attendance report
app.get('/api/department/attendance-report/:driveId', isAuthenticated, checkRole('department'), (req, res) => {
    const driveId = req.params.driveId;

    const query = `
        SELECT 
            c.company_name, coll.job_role, coll.drive_date,
            COUNT(g.roll_no) as total_students,
            SUM(CASE WHEN COALESCE(a.attendance_status, 'Present') = 'Present' THEN 1 ELSE 0 END) as present,
            SUM(CASE WHEN COALESCE(a.attendance_status, 'Present') = 'Absent' THEN 1 ELSE 0 END) as absent,
            SUM(CASE WHEN COALESCE(a.attendance_status, 'Present') = 'Late' THEN 1 ELSE 0 END) as late
        FROM collaborate coll
        JOIN company c ON coll.company_id = c.company_id
        LEFT JOIN give g ON coll.collaborate_id = g.collaborate_id
        LEFT JOIN attendance a ON g.roll_no = a.roll_no AND a.collaborate_id = coll.collaborate_id
        WHERE coll.collaborate_id = ?
        GROUP BY coll.collaborate_id
    `;

    db.query(query, [driveId], (err, results) => {
        if (err) {
            console.error('Error generating attendance report:', err);
            return res.status(500).json({ message: 'Database error' });
        }

        if (results.length === 0) {
            return res.status(404).json({ message: 'Drive not found' });
        }

        res.json(results[0]);
    });
});

// --- End Drive Attendance Management APIs ---

// Confirm placement for a student
app.post('/api/department/place-student', isAuthenticated, checkRole('department'), (req, res) => {
    // Handle FormData for file upload
    const multer = require('multer');
    const upload = multer({
        dest: 'uploads/offer-letters/',
        limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
    }).single('offer_letter');

    upload(req, res, (err) => {
        if (err) {
            console.error('File upload error:', err);
            return res.status(500).json({ message: 'File upload error' });
        }

        const { give_id, final_status, package_lpa, placement_date } = req.body;
        const offerLetterPath = req.file ? req.file.filename : null;

        if (!give_id) {
            return res.status(400).json({ message: 'Missing give_id' });
        }

        // First get the application details
        const getApplicationQuery = `
            SELECT g.roll_no, g.collaborate_id, c.company_name
            FROM give g
            JOIN collaborate coll ON g.collaborate_id = coll.collaborate_id
            JOIN company c ON coll.company_id = c.company_id
            WHERE g.give_id = ?
        `;

        db.query(getApplicationQuery, [give_id], (err, appResults) => {
            if (err) {
                console.error('Error getting application details:', err);
                return res.status(500).json({ message: 'Database error' });
            }

            if (appResults.length === 0) {
                return res.status(404).json({ message: 'Application not found' });
            }

            const app = appResults[0];

            // Update give table
            const updateGiveQuery = `
                UPDATE give
                SET final_status = ?, updated_at = NOW()
                WHERE give_id = ?
            `;

            db.query(updateGiveQuery, [final_status || "Selected", give_id], (err, result) => {
                if (err) {
                    console.error('Error updating give table:', err);
                    return res.status(500).json({ message: 'Database error' });
                }

                // Only insert into place_stud if student is actually placed (Selected)
                if (final_status === 'Selected' || final_status === 'Placed') {
                    // Insert into place_stud table
                    const insertPlacementQuery = `
                        INSERT INTO place_stud (roll_no, collaborate_id, company_name, package_lpa, placement_date, offer_letter_path)
                        VALUES (?, ?, ?, ?, NOW(), ?)
                        ON DUPLICATE KEY UPDATE
                        company_name = VALUES(company_name),
                        package_lpa = VALUES(package_lpa),
                        placement_date = VALUES(placement_date),
                        offer_letter_path = VALUES(offer_letter_path)
                    `;

                    db.query(insertPlacementQuery, [
                        app.roll_no,
                        app.collaborate_id,
                        app.company_name,
                        package_lpa,
                        offerLetterPath
                    ], (err, insertResult) => {
                        if (err) {
                            console.error('Error inserting placement record:', err);
                            return res.status(500).json({ message: 'Database error' });
                        }

                        console.log('Placement record inserted successfully for roll_no:', app.roll_no);
                        console.log('Package LPA:', package_lpa);
                        console.log('Offer letter path:', offerLetterPath);
                        res.json({ message: 'Placement confirmed successfully' });
                    });
                } else {
                    // If not selected, remove any existing placement record
                    const deletePlacementQuery = `
                        DELETE FROM place_stud 
                        WHERE roll_no = ? AND collaborate_id = ?
                    `;

                    db.query(deletePlacementQuery, [app.roll_no, app.collaborate_id], (err, deleteResult) => {
                        if (err) {
                            console.error('Error removing placement record:', err);
                            return res.status(500).json({ message: 'Database error' });
                        }

                        console.log('Placement record removed for roll_no:', app.roll_no, 'Status:', final_status);
                        res.json({ message: `Student status updated to: ${final_status}` });
                    });
                }
            });
        });
    });
});

// Reports API
app.get('/api/department/reports', isAuthenticated, checkRole('department'), (req, res) => {
    const { type } = req.query;

    console.log('=== Reports API called ===');


    if (!type) {
        console.log('❌ No report type provided');
        return res.status(400).json({ message: 'Report type is required' });
    }

    try {
        switch (type) {
            case 'summary':
                const summaryQuery = `
                    SELECT 
                        SUM(CASE WHEN g.final_status = 'Selected' THEN 1 ELSE 0 END) as totalPlaced,
                        ROUND(AVG(CASE WHEN g.final_status = 'Selected' THEN coll.package_lpa ELSE NULL END), 1) as avgPackage,
                        (SELECT COUNT(*) FROM company) as totalCompanies,
                        ROUND(
                            (SUM(CASE WHEN g.final_status = 'Selected' THEN 1 ELSE 0 END) * 100.0) / 
                            (SELECT COUNT(*) FROM student), 2
                        ) as placementRate
                    FROM give g
                    JOIN collaborate coll ON g.collaborate_id = coll.collaborate_id
                `;

                db.query(summaryQuery, (err, results) => {
                    if (err) {
                        console.error('Error in summary reports:', err);
                        return res.status(500).json({ message: 'Database error' });
                    }

                    const summary = results[0] || {
                        totalPlaced: 0,
                        avgPackage: 0,
                        totalCompanies: 0,
                        placementRate: '0%'
                    };


                    res.json(summary);
                });
                break;

            case 'placed':
                const placedQuery = `
        SELECT 
            s.roll_no,
            s.first_name,
            s.last_name,
            c.company_name AS placed_company,
            coll.package_lpa AS placed_package,
            coll.drive_date AS placed_date
        FROM give g
        JOIN student s ON g.roll_no = s.roll_no
        JOIN collaborate coll ON g.collaborate_id = coll.collaborate_id
        JOIN company c ON coll.company_id = c.company_id
        WHERE g.final_status = 'Selected'
        ORDER BY coll.drive_date DESC
    `;

                db.query(placedQuery, (err, results) => {
                    if (err) {
                        console.error('Error in placed reports:', err);
                        return res.status(500).json({ message: 'Database error' });
                    }
                    res.json(results);
                });
                break;

            case 'all_students':
                const allStudentsQuery = `
        SELECT 
            s.roll_no,
            s.first_name,
            s.last_name,
            s.email,
            s.phone,
            s.ssc_percentage,
            s.ssc_year,
            s.ssc_board,
            s.hsc_percentage,
            s.hsc_year,
            s.hsc_board,
            s.graduation_cgpa,
            s.graduation_year,
            s.graduation_branch,
            s.graduation_degree,
            s.graduation_course,
            s.pg_degree,
            s.pg_course,
            s.pg_semester1_cgpa,
            s.pg_semester2_cgpa,
            s.pg_backlogs,
            s.backlogs,
            s.is_placed,
            GROUP_CONCAT(DISTINCT ps.company_name SEPARATOR ', ') as placed_company,
            COUNT(DISTINCT g.give_id) as total_applications,
            COUNT(DISTINCT CASE WHEN g.final_status = 'Selected' THEN g.give_id END) as placement_count
        FROM student s
        LEFT JOIN give g ON s.roll_no = g.roll_no
        LEFT JOIN place_stud ps ON s.roll_no = ps.roll_no
        GROUP BY s.roll_no
        ORDER BY s.roll_no
    `;

                db.query(allStudentsQuery, (err, results) => {
                    if (err) {
                        console.error('Error in all students report:', err);
                        return res.status(500).json({ message: 'Database error' });
                    }
                    res.json(results);
                });
                break;


            case 'company':
                const companyQuery = `
                    SELECT c.company_name, c.hr_name, c.hr_email, c.hr_phone, COUNT(g.give_id) as placed_count, 
                           ROUND(COALESCE(AVG(coll.package_lpa), 0), 1) as avg_package, 
                           COALESCE(MAX(coll.package_lpa), 0) as max_package
                    FROM company c
                    LEFT JOIN collaborate coll ON c.company_id = coll.company_id
                    LEFT JOIN give g ON coll.collaborate_id = g.collaborate_id AND g.final_status = 'Selected'
                    GROUP BY c.company_id
                    ORDER BY placed_count DESC, c.company_name ASC
                `;

                db.query(companyQuery, (err, results) => {
                    if (err) {
                        console.error('Error in company reports:', err);
                        return res.status(500).json({ message: 'Database error' });
                    }

                    res.json(results);
                });
                break;

            case 'round':
                const roundQuery = `
                    SELECT 
                        CASE 
                            WHEN coll.drive_date >= '2024-01-01' AND coll.drive_date < '2024-04-01' THEN 1
                            WHEN coll.drive_date >= '2024-04-01' AND coll.drive_date < '2024-07-01' THEN 2
                            WHEN coll.drive_date >= '2024-07-01' AND coll.drive_date < '2024-10-01' THEN 3
                            WHEN coll.drive_date >= '2024-10-01' AND coll.drive_date < '2025-01-01' THEN 4
                            ELSE 5
                        END as round_no,
                        COUNT(g.give_id) as appeared_count,
                        SUM(CASE WHEN g.final_status = 'Selected' THEN 1 ELSE 0 END) as cleared_count,
                        ROUND(COALESCE(AVG(CASE WHEN g.final_status = 'Selected' THEN coll.package_lpa END), 0), 1) as avg_package,
                        COALESCE(MAX(CASE WHEN g.final_status = 'Selected' THEN coll.package_lpa END), 0) as max_package
                    FROM give g
                    JOIN student s ON g.roll_no = s.roll_no
                    JOIN collaborate coll ON g.collaborate_id = coll.collaborate_id
                    JOIN company c ON coll.company_id = c.company_id
                    GROUP BY round_no
                    ORDER BY round_no
                `;

                db.query(roundQuery, (err, results) => {
                    if (err) {
                        console.error('Error in round reports:', err);
                        return res.status(500).json({ message: 'Database error' });
                    }

                    res.json(results);
                });
                break;

            default:
                res.status(400).json({ message: 'Invalid report type' });
        }
    } catch (error) {
        console.error('Reports API error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});





// Start Server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Access the application at: http://localhost:${PORT}`);
});
