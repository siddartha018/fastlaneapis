import fitz  # PyMuPDF

import utils.transport
import utils.session
def split_pdf(pdf_path, output_folder, chapters):
    """Splits a PDF into multiple chapter PDFs."""
    doc = fitz.open(pdf_path)
    
    for i, (chapter_name, (start, end)) in enumerate(chapters.items(), 1):
        new_pdf = fitz.open()
        for page_num in range(start - 1, end):  # PyMuPDF uses 0-based index
            new_pdf.insert_pdf(doc, from_page=page_num, to_page=page_num)
        
        output_path = f"{output_folder}/Chapter_{i}_{chapter_name}.pdf"
        new_pdf.save(output_path)
        new_pdf.close()
        print(f"Saved: {output_path}")

# Define chapter names and their page ranges
chapters = {
  "Introduction":  (15, 38), # Introduction
"Supervised Learning":(39, 144), # Supervised Learning
"Unsupervised Learning and Preprocessing":(145, 224), # Unsupervised Learning and Preprocessing
"Representing Data and Engineering Features":(225, 264), # Representing Data and Engineering Features
"Model Evaluation and Improvement":(265, 318), # Model Evaluation and Improvement
"Algorithm Chains and Pipelines":(319, 336), # Algorithm Chains and Pipelines
"Working with Text Data":(337, 370), # Working with Text Data
"Wrapping Up":(371, 380) # Wrapping Up
}

# Run the function
split_pdf("ml.pdf", "chap", chapters)
