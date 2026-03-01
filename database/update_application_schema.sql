-- Add application documents columns to give table
ALTER TABLE give 
ADD COLUMN full_name VARCHAR(100),
ADD COLUMN email VARCHAR(100),
ADD COLUMN phone VARCHAR(20),
ADD COLUMN cover_letter TEXT,
ADD COLUMN linkedin VARCHAR(255),
ADD COLUMN portfolio VARCHAR(255),
ADD COLUMN resume_path VARCHAR(255),
ADD COLUMN marks_10th_path VARCHAR(255),
ADD COLUMN marks_12th_path VARCHAR(255),
ADD COLUMN college_marks_paths TEXT,
ADD COLUMN additional_docs_paths TEXT;
