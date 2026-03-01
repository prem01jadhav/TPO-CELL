-- Add pdf_path column to collaborate table
ALTER TABLE collaborate ADD COLUMN pdf_path VARCHAR(255) AFTER venue;
