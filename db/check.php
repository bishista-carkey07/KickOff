<?php
$pdo = new PDO('mysql:host=127.0.0.1;port=3306;dbname=kickoff_db;charset=utf8mb4', 'root', 'bishista@123');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$cols = $pdo->query('SHOW COLUMNS FROM players')->fetchAll(PDO::FETCH_COLUMN);
echo "Players cols: " . implode(', ', $cols) . "\n";

$cols2 = $pdo->query('SHOW COLUMNS FROM matches')->fetchAll(PDO::FETCH_COLUMN);
echo "Matches cols: " . implode(', ', $cols2) . "\n";

$admin = $pdo->query("SELECT id, username, role, password_hash FROM users WHERE role='admin'")->fetch(PDO::FETCH_ASSOC);
echo "Admin: " . json_encode($admin) . "\n";
if ($admin) {
    echo "Password bishista@123 OK: " . (password_verify('bishista@123', $admin['password_hash']) ? 'YES' : 'NO') . "\n";
    echo "Password Bishista_Carkey OK: " . (password_verify('Bishista_Carkey', $admin['password_hash']) ? 'YES' : 'NO') . "\n";
}
