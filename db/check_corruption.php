<?php
require_once __DIR__ . '/../backend/db.php';
$pdo = DB::getInstance();
$stmt = $pdo->prepare("SELECT id, display_name FROM players");
$stmt->execute();
$players = $stmt->fetchAll();
foreach ($players as $p) {
    if (preg_match('/[\r\n\t]/', $p['display_name'])) {
        echo "Corrupt player ID: " . $p['id'] . " Name: " . json_encode($p['display_name']) . "\n";
    }
}
$stmt = $pdo->prepare("SELECT id, username FROM users");
$stmt->execute();
foreach ($stmt->fetchAll() as $u) {
    if (preg_match('/[\r\n\t]/', $u['username'])) {
        echo "Corrupt user ID: " . $u['id'] . " Username: " . json_encode($u['username']) . "\n";
    }
}
echo "Check finished.\n";
