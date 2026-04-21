<?php
require_once dirname(__DIR__) . '/backend/db.php';
try {
    $pdo = DB::getInstance();
    echo "SUCCESS: DATABASE CONNECTED\n";
    
    // Check if tables exist
    $tables = $pdo->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN);
    echo "TABLES FOUND: " . implode(", ", $tables) . "\n";
    
    // Check players count
    if (in_array('players', $tables)) {
        $count = $pdo->query("SELECT COUNT(*) FROM players")->fetchColumn();
        echo "PLAYERS COUNT: " . $count . "\n";
    } else {
        echo "WARNING: 'players' table missing!\n";
    }
} catch (Exception $e) {
    echo "FAILURE: " . $e->getMessage() . "\n";
}
