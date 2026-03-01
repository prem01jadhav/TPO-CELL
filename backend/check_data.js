
const mysql = require('mysql2');
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'tpo_erp_system'
});
db.query('SELECT roll_no, first_name, last_name, hsc_board FROM student WHERE roll_no IN ("103", "104")', (err, rows) => {
    if (err) {
        console.error(err);
    } else {
        console.log(JSON.stringify(rows));
    }
    db.end();
});
