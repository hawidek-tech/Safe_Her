-- AlterTable
ALTER TABLE `EmergencyEvent` MODIFY `trigger` ENUM('BUTTON', 'RAPID_PRESS', 'VOICE', 'SMS', 'USSD', 'SHORTCUT', 'IVR') NOT NULL;

