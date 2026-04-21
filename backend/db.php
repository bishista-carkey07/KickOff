<?php
if (session_status() !== PHP_SESSION_ACTIVE) session_start();
ini_set('display_errors', 0); // Don't leak PHP errors into JSON responses
error_reporting(E_ALL);

class DB {
    private static $instance = null;
    private $pdo;

    private function __construct() {
        $host = '127.0.0.1';
        $db   = 'kickoff_db';
        $user = 'root';
        $pass = 'Bishu7009@';
        $charset = 'utf8';

        $dsn = "mysql:host=$host;port=3306;dbname=$db;charset=$charset";
        $options = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ];
        
        try {
            $this->pdo = new PDO($dsn, $user, $pass, $options);
        } catch (\PDOException $e) {
            // If the database doesn't exist yet, we will just connect to host securely
            $dsn_no_db = "mysql:host=$host;port=3306;charset=$charset";
            try {
                $this->pdo = new PDO($dsn_no_db, $user, $pass, $options);
            } catch (\PDOException $e2) {
                // Return 200 so the Javascript fetch doesn't throw a generic "Network error".
                // This lets the specific MySQL rejection text display straight on the login screen.
                http_response_code(200);
                echo json_encode(["status" => "error", "message" => "MySQL Connection Failed: " . $e->getMessage()]);
                exit();
            }
        }
    }

    public static function getInstance() {
        if (self::$instance == null) {
            self::$instance = new DB();
        }
        return self::$instance->pdo;
    }
}

// End of file
