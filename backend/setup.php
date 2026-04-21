<?php
header('Content-Type: application/json');
require_once 'db.php';

try {
    $pdo = DB::getInstance();
    
    // Read the schema.sql file
    $schemaPath = '../db/schema.sql';
    if (!file_exists($schemaPath)) {
        throw new Exception("schema.sql file not found in db directory.");
    }
    
    $sql = file_get_contents($schemaPath);
    
    // Execute multiple queries
    $pdo->exec($sql);
    
    echo json_encode(["status" => "success", "message" => "Database initialized successfully!"]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => $e->getMessage()]);
}
?>
