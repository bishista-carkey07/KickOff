<?php
header('Content-Type: application/json');
require_once 'backend/db.php';
$pdo = DB::getInstance();

$result = [];

// List all users (no passwords)
try {
    $stmt = $pdo->query("SELECT id, username, role, created_at FROM users ORDER BY id");
    $result['users'] = $stmt->fetchAll();
} catch(Exception $e) {
    $result['users_error'] = $e->getMessage();
}

// Count players
try {
    $stmt = $pdo->query("SELECT COUNT(*) as cnt FROM players");
    $result['player_count'] = $stmt->fetch()['cnt'];
} catch(Exception $e) {
    $result['players_error'] = $e->getMessage();
}

// Test password verify for admin (common passwords)
try {
    $stmt = $pdo->prepare("SELECT username, password_hash, role FROM users WHERE role = 'admin' LIMIT 1");
    $stmt->execute();
    $admin = $stmt->fetch();
    if ($admin) {
        $result['admin_username'] = $admin['username'];
        $result['admin_hash_prefix'] = substr($admin['password_hash'], 0, 10) . '...';
        // Test common passwords
        $testPasswords = ['admin', 'admin123', 'password', 'kickoff', 'kickoff123', 'bishista', 'bishista@123', '123456'];
        foreach ($testPasswords as $p) {
            if (password_verify($p, $admin['password_hash'])) {
                $result['admin_password_is'] = $p;
                break;
            }
        }
        if (!isset($result['admin_password_is'])) {
            $result['admin_password_note'] = 'Not one of the common passwords tested';
        }
    } else {
        $result['admin_note'] = 'No admin user found!';
    }
} catch(Exception $e) {
    $result['admin_error'] = $e->getMessage();
}

// Check DB name
try {
    $row = $pdo->query("SELECT DATABASE() as db")->fetch();
    $result['database'] = $row['db'];
} catch(Exception $e) {
    $result['db_error'] = $e->getMessage();
}

echo json_encode($result, JSON_PRETTY_PRINT);
