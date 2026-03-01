const mysql = require('mysql2');
const fs = require('fs');
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'tpo_erp_system'
});

const tables = ['student', 'give', 'place_stud', 'company', 'collaborate'];
let output = '';
let completed = 0;

tables.forEach(table => {
    db.query(`DESCRIBE ${table}`, (err, rows) => {
        output += `\n--- ${table} ---\n`;
        if (err) {
            output += `Error: ${err.message}\n`;
        } else {
            rows.forEach(row => {
                output += `${row.Field} (${row.Type})\n`;
            });
        }
        completed++;
        if (completed === tables.length) {
            fs.writeFileSync('schema_output.txt', output);
            console.log('Schema saved to schema_output.txt');
            db.end();
        }
    });
});
