-- ============================================================
-- CONTACT MANAGEMENT SYSTEM - DBMS PROJECT
-- ============================================================
-- Run this entire file in MySQL Workbench
-- ============================================================

-- Create and use the database
DROP DATABASE IF EXISTS contact_management;
CREATE DATABASE contact_management;
USE contact_management;


-- ============================================================
-- PHASE I - SCHEMA CREATION AND DATA POPULATION
-- ============================================================

-- ---- Schema Creation ----

CREATE TABLE Contacts (
  contact_id INT PRIMARY KEY,
  first_name VARCHAR(50),
  last_name VARCHAR(50),
  email VARCHAR(100),
  phone VARCHAR(20),
  address VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE ContactGroups (
  group_id INT PRIMARY KEY,
  group_name VARCHAR(50),
  description TEXT
);

CREATE TABLE ContactGroupMapping (
  mapping_id INT PRIMARY KEY,
  contact_id INT,
  group_id INT,
  FOREIGN KEY (contact_id) REFERENCES Contacts(contact_id),
  FOREIGN KEY (group_id) REFERENCES ContactGroups(group_id)
);

CREATE TABLE Interactions (
  interaction_id INT PRIMARY KEY,
  contact_id INT,
  interaction_type VARCHAR(50),
  interaction_date DATE,
  notes TEXT,
  FOREIGN KEY (contact_id) REFERENCES Contacts(contact_id)
);


-- ---- Data Population ----

INSERT INTO Contacts (contact_id, first_name, last_name, email, phone, address) VALUES
(1, 'John', 'Doe', 'john.doe@gmail.com', '123-456-7890', '123 Main St, Anytown'),
(2, 'Jane', 'Smith', 'jane.smith@yahoo.com', '987-654-3210', '456 Oak Ave, Somesville'),
(3, 'Bob', 'Johnson', 'bob.j@hotmail.com', '555-123-4567', '789 Pine Rd, Othercity'),
(4, 'Alice', 'Williams', 'alice.w@gmail.com', '111-222-3333', '321 Elm St, Anytown');

INSERT INTO ContactGroups (group_id, group_name, description) VALUES
(1, 'Family', 'Close and extended family members'),
(2, 'Friends', 'Personal friends'),
(3, 'Work', 'Colleagues and professional contacts');

INSERT INTO ContactGroupMapping (mapping_id, contact_id, group_id) VALUES
(1, 1, 1), (2, 2, 2), (3, 3, 3), (4, 4, 3), (5, 1, 2);

INSERT INTO Interactions (interaction_id, contact_id, interaction_type, interaction_date, notes) VALUES
(1, 1, 'Call', '2023-10-26', 'Discussed upcoming family reunion.'),
(2, 2, 'Email', '2023-10-25', 'Sent invitation to dinner party.'),
(3, 3, 'Meeting', '2023-10-24', 'Project planning session.'),
(4, 4, 'Call', '2023-10-26', 'Quick check-in on project status.');


-- ============================================================
-- PHASE 2 - ADVANCED SQL OPERATIONS
-- ============================================================

-- ---- 1. BASIC SELECT Queries ----

-- 1.1 Retrieve all contacts ordered by last name ascending, and first name ascending.
SELECT * FROM Contacts 
ORDER BY last_name ASC, first_name ASC;

-- 1.2 Find all contacts that have an email ending in '@gmail.com'
SELECT * FROM Contacts 
WHERE email LIKE '%@gmail.com';

-- 1.3 Retrieve contacts who do not have an interaction recorded. (Using LEFT JOIN)
SELECT c.* 
FROM Contacts c 
LEFT JOIN Interactions i ON c.contact_id = i.contact_id 
WHERE i.interaction_id IS NULL;

-- 1.4 Find the total number of contacts in each group. (Output: group_name, contact_count)
SELECT cg.group_name, COUNT(cgm.contact_id) as contact_count
FROM ContactGroups cg
LEFT JOIN ContactGroupMapping cgm ON cg.group_id = cgm.group_id
GROUP BY cg.group_name;


-- ---- 2. INTERMEDIATE SQL (Joins & Subqueries) ----

-- 2.1 List the contact names (first & last) along with the names of the groups they belong to.
SELECT c.first_name, c.last_name, cg.group_name
FROM Contacts c
JOIN ContactGroupMapping cgm ON c.contact_id = cgm.contact_id
JOIN ContactGroups cg ON cgm.group_id = cg.group_id;

-- 2.2 Find the most recent interaction for each contact. (Output: contact_name, interaction_date, interaction_type)
SELECT CONCAT(c.first_name, ' ', c.last_name) AS contact_name, i.interaction_date, i.interaction_type
FROM Contacts c
JOIN Interactions i ON c.contact_id = i.contact_id
WHERE i.interaction_date = (
    SELECT MAX(interaction_date) 
    FROM Interactions 
    WHERE contact_id = c.contact_id
);

-- 2.3 Identify the contacts who belong to more than one group.
SELECT c.contact_id, c.first_name, c.last_name
FROM Contacts c
JOIN ContactGroupMapping cgm ON c.contact_id = cgm.contact_id
GROUP BY c.contact_id, c.first_name, c.last_name
HAVING COUNT(cgm.group_id) > 1;


-- ---- 3. VIEWS ----

-- 3.1 ContactOverview: A view containing contact details along with their assigned groups.
CREATE VIEW ContactOverview AS
SELECT c.first_name, c.last_name, c.phone, c.email, cg.group_name
FROM Contacts c
LEFT JOIN ContactGroupMapping cgm ON c.contact_id = cgm.contact_id
LEFT JOIN ContactGroups cg ON cgm.group_id = cg.group_id;

-- 3.2 RecentInteractions: A view showing interactions that occurred in the last 30 days.
CREATE VIEW RecentInteractions AS
SELECT * FROM Interactions
WHERE interaction_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY);


-- ---- 4. STORED PROCEDURES ----

-- 4.1 AddContactWithGroup: Inserts a new contact and assigns them to a group.
DELIMITER //
CREATE PROCEDURE AddContactWithGroup(
    IN p_first_name VARCHAR(50),
    IN p_last_name VARCHAR(50),
    IN p_email VARCHAR(100),
    IN p_phone VARCHAR(20),
    IN p_address VARCHAR(255),
    IN p_group_id INT
)
BEGIN
    DECLARE new_contact_id INT;
    DECLARE new_mapping_id INT;
    DECLARE exit handler for sqlexception
    BEGIN
        ROLLBACK;
        SELECT 'An error occurred during contact creation' AS ErrorMessage;
    END;

    START TRANSACTION;
    
    -- Generate new contact_id
    SELECT IFNULL(MAX(contact_id), 0) + 1 INTO new_contact_id FROM Contacts;
    
    INSERT INTO Contacts (contact_id, first_name, last_name, email, phone, address)
    VALUES (new_contact_id, p_first_name, p_last_name, p_email, p_phone, p_address);
    
    -- Generate new mapping_id
    SELECT IFNULL(MAX(mapping_id), 0) + 1 INTO new_mapping_id FROM ContactGroupMapping;
    
    INSERT INTO ContactGroupMapping (mapping_id, contact_id, group_id)
    VALUES (new_mapping_id, new_contact_id, p_group_id);
    
    COMMIT;
    SELECT 'Contact added successfully' AS SuccessMessage;
END //
DELIMITER ;

-- 4.2 GetContactInteractions: Retrieves all interactions for a given contact_id.
DELIMITER //
CREATE PROCEDURE GetContactInteractions(IN p_contact_id INT)
BEGIN
    SELECT * FROM Interactions WHERE contact_id = p_contact_id;
END //
DELIMITER ;


-- ---- 5. TRIGGERS ----

-- 5.1 UpdateLastModified: Automatically updates updated_at when a contact record is modified.
DELIMITER //
CREATE TRIGGER UpdateLastModified
BEFORE UPDATE ON Contacts
FOR EACH ROW
BEGIN
    SET NEW.updated_at = CURRENT_TIMESTAMP;
END //
DELIMITER ;

-- 5.2 LogInteraction: Logs every new interaction to an AuditLog table.

-- Create the AuditLog table
CREATE TABLE AuditLog (
    log_id INT AUTO_INCREMENT PRIMARY KEY,
    action_type VARCHAR(50),
    table_name VARCHAR(50),
    record_id INT,
    action_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create the trigger
DELIMITER //
CREATE TRIGGER LogInteraction
AFTER INSERT ON Interactions
FOR EACH ROW
BEGIN
    INSERT INTO AuditLog (action_type, table_name, record_id)
    VALUES ('INSERT', 'Interactions', NEW.interaction_id);
END //
DELIMITER ;


-- ============================================================
-- VERIFICATION: Test the stored procedures and views
-- ============================================================

-- Test AddContactWithGroup procedure
CALL AddContactWithGroup('Charlie', 'Brown', 'charlie.b@gmail.com', '444-555-6666', '100 Maple Dr, Newville', 1);

-- Verify the new contact was added
SELECT * FROM Contacts;

-- Test GetContactInteractions procedure
CALL GetContactInteractions(1);

-- Query the ContactOverview view
SELECT * FROM ContactOverview;

-- Query the RecentInteractions view
SELECT * FROM RecentInteractions;

-- Check AuditLog for trigger activity
SELECT * FROM AuditLog;
