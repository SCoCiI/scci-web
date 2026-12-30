-- Injury levels (PRD-0009 §4.2): "minor" becomes "superficial", plus self_treated and hospitalised.
-- Widen first so existing rows stay valid, move them, then drop the old value.
ALTER TABLE `incident` MODIFY `injury` ENUM('none', 'minor', 'superficial', 'self_treated', 'medical', 'hospitalised', 'unknown') NOT NULL;
UPDATE `incident` SET `injury` = 'superficial' WHERE `injury` = 'minor';
ALTER TABLE `incident` MODIFY `injury` ENUM('none', 'superficial', 'self_treated', 'medical', 'hospitalised', 'unknown') NOT NULL;
