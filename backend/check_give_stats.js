
const mysql = require('mysql2');
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'tpo_erp_system'
});
db.query('SELECT roll_no, collaborate_id, final_status FROM give WHERE final_status = "Selected"', (err, rows) => {
    if (err) {
        console.error(err);
    } else {
        console.log('Selected students:', JSON.stringify(rows));
        db.query('SELECT COUNT(*) as total FROM give', (err, result) => {
            if (!err) console.log('Total give records:', JSON.stringify(result));
            db.end();
        });
    }
});
