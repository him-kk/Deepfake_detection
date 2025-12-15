import os
import sys
from flask import Flask, request, jsonify, render_template, url_for
from flask_cors import CORS
import tensorflow as tf
import numpy as np
import cv2
from PIL import Image
import io
import base64
import json
from werkzeug.utils import secure_filename
import logging
from datetime import datetime

# Add parent directory to path to import models
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize Flask app
app = Flask(__name__, template_folder='../templates', static_folder='../static')
CORS(app)

# Configuration
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max file size
app.config['UPLOAD_FOLDER'] = 'uploads'

# Allowed file extensions
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'webp'}
ALLOWED_VIDEO_EXTENSIONS = {'mp4', 'avi', 'mov', 'wmv', 'flv', 'webm', 'mkv'}

# Create upload directory
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Global model variable
model = None
model_path = r'C:\Users\hp\Desktop\somlhim\models\__pycache__\model_epoch_01.h5'

def allowed_file(filename, allowed_extensions):
    """Check if file extension is allowed"""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in allowed_extensions

def load_model():
    """Load the deepfake detection model"""
    global model
    try:
        if os.path.exists(model_path):
            logger.info(f"Loading model from {model_path}")
            model = tf.keras.models.load_model(model_path)
            logger.info("Model loaded successfully")
            logger.info(f"Model output shape: {model.output_shape}")
        else:
            logger.error(f"Model file not found at {model_path}")
            model = None
    except Exception as e:
        logger.error(f"Error loading model: {str(e)}")
        model = None

def preprocess_image(image_bytes):
    """Preprocess image for model prediction"""
    try:
        # Convert bytes to PIL Image
        image = Image.open(io.BytesIO(image_bytes))
        
        # Convert RGBA to RGB if necessary
        if image.mode == 'RGBA':
            image = image.convert('RGB')
        
        # Resize to model input size - CORRECTED TO 256x256
        image = image.resize((256, 256))
        
        # Convert to numpy array and normalize
        image_array = np.array(image) / 255.0
        
        # Add batch dimension
        image_array = np.expand_dims(image_array, axis=0)
        
        return image_array
    except Exception as e:
        logger.error(f"Error preprocessing image: {str(e)}")
        raise

def extract_frames_from_video(video_path, max_frames=10):
    """Extract frames from video for analysis"""
    frames = []
    try:
        logger.info(f"Opening video file: {video_path}")
        cap = cv2.VideoCapture(video_path)
        
        if not cap.isOpened():
            logger.error(f"Failed to open video file: {video_path}")
            return []
        
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        fps = cap.get(cv2.CAP_PROP_FPS)
        duration = total_frames / fps if fps > 0 else 0
        
        logger.info(f"Video info - Total frames: {total_frames}, FPS: {fps}, Duration: {duration:.2f}s")
        
        if total_frames == 0:
            logger.error("Video has 0 frames")
            cap.release()
            return []
        
        # Extract frames at regular intervals
        frame_indices = np.linspace(0, total_frames-1, min(max_frames, total_frames), dtype=int)
        logger.info(f"Extracting frames at indices: {frame_indices}")
        
        for idx in frame_indices:
            cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
            ret, frame = cap.read()
            if ret:
                # Convert BGR to RGB
                frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                frames.append(frame)
                logger.info(f"Successfully extracted frame {idx}, shape: {frame.shape}")
            else:
                logger.warning(f"Failed to read frame at index {idx}")
        
        cap.release()
        logger.info(f"Total frames extracted: {len(frames)}")
        return frames
    except Exception as e:
        logger.error(f"Error extracting frames from video: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return []

def process_prediction(prediction):
    """
    Process model prediction - handles binary sigmoid output (0-1)
    Model output: Single value where closer to 1 = Fake, closer to 0 = Real
    
    Returns: (predicted_class, real_confidence, fake_confidence)
    """
    try:
        # Get the raw prediction value
        raw_value = float(prediction[0][0])
        
        # The model outputs: 0 = Real, 1 = Fake
        fake_confidence = raw_value
        real_confidence = 1.0 - raw_value
        
        # Determine class - using 0.5 threshold
        predicted_class = 'Fake' if fake_confidence >= 0.5 else 'Real'
        
        logger.info(f"Raw prediction: {raw_value:.4f}, Class: {predicted_class}, Real: {real_confidence:.2%}, Fake: {fake_confidence:.2%}")
        
        return predicted_class, real_confidence, fake_confidence
    
    except Exception as e:
        logger.error(f"Error processing prediction: {str(e)}")
        logger.error(f"Prediction shape: {prediction.shape}")
        logger.error(f"Prediction content: {prediction}")
        raise

@app.route('/')
def index():
    """Render the main page"""
    return render_template('index.html')

@app.route('/api/detect', methods=['POST'])
def detect_deepfake():
    """API endpoint for deepfake detection"""
    try:
        if 'file' not in request.files:
            return jsonify({'error': 'No file provided'}), 400
        
        file = request.files['file']
        
        if file.filename == '':
            return jsonify({'error': 'No file selected'}), 400
        
        # Handle image files
        if allowed_file(file.filename, ALLOWED_EXTENSIONS):
            # Read image bytes
            image_bytes = file.read()
            
            # Preprocess image
            processed_image = preprocess_image(image_bytes)
            
            # Make prediction
            if model:
                prediction = model.predict(processed_image, verbose=0)
                
                # Process prediction
                predicted_class, real_confidence, fake_confidence = process_prediction(prediction)
                
                result = {
                    'filename': secure_filename(file.filename),
                    'prediction': {
                        'class': predicted_class,
                        'confidence': {
                            'real': float(real_confidence),
                            'fake': float(fake_confidence)
                        }
                    },
                    'processing_time': datetime.now().isoformat()
                }
                
                logger.info(f"Processed {file.filename}: {predicted_class} (Real: {real_confidence:.2%}, Fake: {fake_confidence:.2%})")
                
                return jsonify(result)
            else:
                return jsonify({'error': 'Model not loaded'}), 500
        
        # Handle video files
        elif allowed_file(file.filename, ALLOWED_VIDEO_EXTENSIONS):
            logger.info(f"Processing video file: {file.filename}")
            
            # Save video temporarily
            filename = secure_filename(file.filename)
            video_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            file.save(video_path)
            
            logger.info(f"Video saved to: {video_path}")
            logger.info(f"File size: {os.path.getsize(video_path)} bytes")
            
            # Extract frames
            frames = extract_frames_from_video(video_path, max_frames=5)
            
            logger.info(f"Extracted {len(frames)} frames from video")
            
            if not frames:
                logger.error("No frames could be extracted from video")
                return jsonify({'error': 'Could not extract frames from video. Video may be corrupted or in unsupported format.'}), 400
            
            # Analyze each frame
            frame_results = []
            for i, frame in enumerate(frames):
                # Resize frame to model input size - CORRECTED TO 256x256
                frame_resized = cv2.resize(frame, (256, 256))
                frame_array = frame_resized / 255.0
                frame_array = np.expand_dims(frame_array, axis=0)
                
                # Make prediction
                if model:
                    prediction = model.predict(frame_array, verbose=0)
                    
                    # Process prediction
                    predicted_class, real_confidence, fake_confidence = process_prediction(prediction)
                    
                    frame_results.append({
                        'frame': i + 1,
                        'prediction': {
                            'class': predicted_class,
                            'confidence': {
                                'real': float(real_confidence),
                                'fake': float(fake_confidence)
                            }
                        }
                    })
            
            # Calculate overall video prediction
            fake_confidences = [frame['prediction']['confidence']['fake'] for frame in frame_results]
            real_confidences = [frame['prediction']['confidence']['real'] for frame in frame_results]
            
            avg_fake_confidence = float(np.mean(fake_confidences))
            avg_real_confidence = float(np.mean(real_confidences))
            
            overall_prediction = 'Fake' if avg_fake_confidence >= 0.5 else 'Real'
            
            # Clean up temporary video file
            try:
                os.remove(video_path)
            except Exception as e:
                logger.warning(f"Could not remove temporary video file: {str(e)}")
            
            result = {
                'filename': filename,
                'prediction': {
                    'class': overall_prediction,
                    'confidence': {
                        'real': avg_real_confidence,
                        'fake': avg_fake_confidence
                    }
                },
                'frame_analysis': frame_results,
                'processing_time': datetime.now().isoformat()
            }
            
            return jsonify(result)
        
        else:
            return jsonify({'error': 'Unsupported file format'}), 400
    
    except Exception as e:
        logger.error(f"Error in detection: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': f'Processing failed: {str(e)}'}), 500

@app.route('/api/batch_detect', methods=['POST'])
def batch_detect():
    """API endpoint for batch deepfake detection"""
    try:
        if 'files' not in request.files:
            return jsonify({'error': 'No files provided'}), 400
        
        files = request.files.getlist('files')
        results = []
        
        for file in files:
            # Handle both images and videos
            if file and file.filename:
                is_video = allowed_file(file.filename, ALLOWED_VIDEO_EXTENSIONS)
                is_image = allowed_file(file.filename, ALLOWED_EXTENSIONS)
                
                logger.info(f"Processing file: {file.filename}, is_video: {is_video}, is_image: {is_image}")
                
                if not (is_video or is_image):
                    logger.warning(f"Skipping unsupported file: {file.filename}")
                    results.append({
                        'filename': secure_filename(file.filename),
                        'error': 'Unsupported file format',
                        'status': 'error'
                    })
                    continue
                
                try:
                    # Check if it's a video file
                    if is_video:
                        logger.info(f"Processing video in batch: {file.filename}")
                        
                        # Save video temporarily
                        filename = secure_filename(file.filename)
                        video_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
                        file.save(video_path)
                        
                        # Extract frames
                        frames = extract_frames_from_video(video_path, max_frames=5)
                        
                        if not frames:
                            results.append({
                                'filename': secure_filename(file.filename),
                                'error': 'Could not extract frames from video',
                                'status': 'error'
                            })
                            continue
                        
                        # Analyze each frame
                        frame_results = []
                        for i, frame in enumerate(frames):
                            frame_resized = cv2.resize(frame, (256, 256))
                            frame_array = frame_resized / 255.0
                            frame_array = np.expand_dims(frame_array, axis=0)
                            
                            if model:
                                prediction = model.predict(frame_array, verbose=0)
                                predicted_class, real_confidence, fake_confidence = process_prediction(prediction)
                                
                                frame_results.append({
                                    'frame': i + 1,
                                    'prediction': {
                                        'class': predicted_class,
                                        'confidence': {
                                            'real': float(real_confidence),
                                            'fake': float(fake_confidence)
                                        }
                                    }
                                })
                        
                        # Calculate overall video prediction
                        fake_confidences = [frame['prediction']['confidence']['fake'] for frame in frame_results]
                        real_confidences = [frame['prediction']['confidence']['real'] for frame in frame_results]
                        
                        avg_fake_confidence = float(np.mean(fake_confidences))
                        avg_real_confidence = float(np.mean(real_confidences))
                        
                        overall_prediction = 'Fake' if avg_fake_confidence >= 0.5 else 'Real'
                        
                        # Clean up video file
                        try:
                            os.remove(video_path)
                        except Exception as e:
                            logger.warning(f"Could not remove temporary video file: {str(e)}")
                        
                        results.append({
                            'filename': secure_filename(file.filename),
                            'prediction': {
                                'class': overall_prediction,
                                'confidence': {
                                    'real': avg_real_confidence,
                                    'fake': avg_fake_confidence
                                }
                            },
                            'frame_analysis': frame_results,
                            'type': 'video',
                            'status': 'success'
                        })
                    
                    # Handle image files
                    else:
                        # Read image bytes
                        image_bytes = file.read()
                        
                        # Preprocess image
                        processed_image = preprocess_image(image_bytes)
                        
                        # Make prediction
                        if model:
                            prediction = model.predict(processed_image, verbose=0)
                            
                            # Process prediction
                            predicted_class, real_confidence, fake_confidence = process_prediction(prediction)
                            
                            results.append({
                                'filename': secure_filename(file.filename),
                                'prediction': {
                                    'class': predicted_class,
                                    'confidence': {
                                        'real': float(real_confidence),
                                        'fake': float(fake_confidence)
                                    }
                                },
                                'type': 'image',
                                'status': 'success'
                            })
                        else:
                            results.append({
                                'filename': secure_filename(file.filename),
                                'error': 'Model not available',
                                'status': 'error'
                            })
                
                except Exception as e:
                    logger.error(f"Error processing file {file.filename}: {str(e)}")
                    import traceback
                    logger.error(traceback.format_exc())
                    results.append({
                        'filename': secure_filename(file.filename),
                        'error': str(e),
                        'status': 'error'
                    })
        
        return jsonify({
            'results': results,
            'total_files': len(files),
            'successful_detections': len([r for r in results if r.get('status') == 'success']),
            'processing_time': datetime.now().isoformat()
        })
    
    except Exception as e:
        logger.error(f"Error in batch detection: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': f'Batch processing failed: {str(e)}'}), 500

@app.route('/api/model_info', methods=['GET'])
def model_info():
    """Get model information"""
    try:
        if model:
            # Get model summary
            summary_list = []
            model.summary(print_fn=lambda x: summary_list.append(x))
            
            # Get output shape to determine model type
            output_shape = model.output_shape
            output_units = output_shape[-1] if len(output_shape) > 1 else 1
            
            model_type = 'Binary Classification (Sigmoid)' if output_units == 1 else f'Multi-class (Softmax, {output_units} classes)'
            
            return jsonify({
                'model_loaded': True,
                'input_shape': str(model.input_shape),
                'output_shape': str(output_shape),
                'output_units': output_units,
                'model_type': model_type,
                'model_summary': '\n'.join(summary_list),
                'status': 'ready'
            })
        else:
            return jsonify({
                'model_loaded': False,
                'status': 'not_ready',
                'message': 'Model not loaded or not available'
            })
    except Exception as e:
        logger.error(f"Error getting model info: {str(e)}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'model_loaded': model is not None,
        'timestamp': datetime.now().isoformat()
    })

@app.errorhandler(413)
def too_large(e):
    return jsonify({'error': 'File too large. Maximum size is 16MB.'}), 413

@app.errorhandler(500)
def internal_error(e):
    return jsonify({'error': 'Internal server error'}), 500

if __name__ == '__main__':
    # Load model before starting the server
    load_model()
    
    # Run the Flask app
    app.run(debug=True, host='0.0.0.0', port=5000)