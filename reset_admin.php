<?php
require_once 'backend/db.php';

$username = 'Bishista_Carkey';
$password = 'bishista@123';
$hash = password_hash($password, PASSWORD_DEFAULT);

try {
    $pdo = DB::getInstance();

    // Delete any existing admin and re-insert cleanly
    $pdo->exec("DELETE FROM users WHERE role = 'admin'");
    $stmt = $pdo->prepare("INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'admin')");
    $stmt->execute([$username, $hash]);

    echo "✅ Admin reset successfully!<br>";
    echo "Username: <strong>$username</strong><br>";
    echo "Password: <strong>$password</strong><br>";
    echo "<br><strong style='color:red'>⚠️ DELETE this file (reset_admin.php) from your server immediately after logging in!</strong>";
} catch (Exception $e) {
    echo "❌ Error: " . $e->getMessage();
}
