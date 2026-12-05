-- Additive only: appends two values to the END of the ReportCategory ENUM.
-- Existing values keep their order and stored representation, so no existing row changes.
-- No data is modified or deleted. USSD/SMS keypad numbering is unaffected (positional list unchanged in code).
-- AlterTable
ALTER TABLE `GBVReport` MODIFY `category` ENUM('DOMESTIC_VIOLENCE', 'SEXUAL_VIOLENCE', 'HARASSMENT', 'CHILD_ABUSE', 'TRAFFICKING', 'PSYCHOLOGICAL_ABUSE', 'ECONOMIC_ABUSE', 'OTHER', 'DIGITAL_VIOLENCE', 'FORCED_CHILD_MARRIAGE') NOT NULL;
