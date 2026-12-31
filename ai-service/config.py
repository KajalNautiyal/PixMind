import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    PORT = int(os.getenv('AI_PORT', 5001))
    DEBUG = os.getenv('AI_DEBUG', 'True').lower() == 'true'
    UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), '..', 'backend', 'uploads')
    FACE_CROP_FOLDER = os.path.join(os.path.dirname(__file__), '..', 'backend', 'uploads', 'faces')
    MAX_CONTENT_LENGTH = 10 * 1024 * 1024  # 10MB max

    # OCR Settings
    OCR_LANGUAGES = ['en', 'hi']

    # Face Detection Settings
    FACE_MODEL_NAME = 'buffalo_l'
    FACE_SIMILARITY_THRESHOLD = 0.6  # cosine similarity threshold for same person
    FACE_MIN_DET_SCORE = float(os.getenv('FACE_MIN_DET_SCORE', 0.55))

    # Semantic Search (CLIP) & Object Detection (YOLO) Settings
    CLIP_MODEL_NAME = os.getenv('CLIP_MODEL_NAME', 'ViT-B-32')
    CLIP_PRETRAINED = os.getenv('CLIP_PRETRAINED', 'openai')
    YOLO_MODEL_NAME = os.getenv('YOLO_MODEL_NAME', 'yolov8n.pt')
    YOLO_MIN_CONFIDENCE = float(os.getenv('YOLO_MIN_CONFIDENCE', 0.35))
