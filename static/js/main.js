let selectedFiles = [];
let currentAnalysis = null;

// DOM elements
const uploadZone = document.getElementById('uploadZone');
const fileInput = document.getElementById('fileInput');
const filePreview = document.getElementById('filePreview');
const previewGrid = document.getElementById('previewGrid');
const resultsContainer = document.getElementById('resultsContainer');
const resultsGrid = document.getElementById('resultsGrid');
const loadingOverlay = document.getElementById('loadingOverlay');
const progressFill = document.getElementById('progressFill');

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    initializeEventListeners();
    initializeNavigation();
    checkModelStatus();
});

// Initialize event listeners
function initializeEventListeners() {
    // File upload events
    uploadZone.addEventListener('click', () => fileInput.click());
    uploadZone.addEventListener('dragover', handleDragOver);
    uploadZone.addEventListener('drop', handleDrop);
    uploadZone.addEventListener('dragleave', handleDragLeave);
    
    fileInput.addEventListener('change', handleFileSelect);
    
    // Navigation events
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', handleNavigation);
    });
    
    // Mobile menu toggle
    const navToggle = document.querySelector('.nav-toggle');
    if (navToggle) {
        navToggle.addEventListener('click', toggleMobileMenu);
    }
}

// Navigation functions
function initializeNavigation() {
    const sections = document.querySelectorAll('section[id]');
    const navLinks = document.querySelectorAll('.nav-link');
    
    // Smooth scrolling for navigation links
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('href').substring(1);
            const targetSection = document.getElementById(targetId);
            
            if (targetSection) {
                targetSection.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        });
    });
    
    // Update active nav link on scroll
    window.addEventListener('scroll', () => {
        let current = '';
        sections.forEach(section => {
            const sectionTop = section.offsetTop - 100;
            const sectionHeight = section.clientHeight;
            if (window.pageYOffset >= sectionTop && 
                window.pageYOffset < sectionTop + sectionHeight) {
                current = section.getAttribute('id');
            }
        });
        
        navLinks.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === `#${current}`) {
                link.classList.add('active');
            }
        });
    });
}

function handleNavigation(e) {
    e.preventDefault();
    const targetId = e.target.getAttribute('href').substring(1);
    const targetSection = document.getElementById(targetId);
    
    if (targetSection) {
        targetSection.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }
}

function toggleMobileMenu() {
    const navLinks = document.querySelector('.nav-links');
    navLinks.classList.toggle('active');
}

// File upload functions
function handleDragOver(e) {
    e.preventDefault();
    uploadZone.classList.add('dragover');
}

function handleDragLeave(e) {
    e.preventDefault();
    uploadZone.classList.remove('dragover');
}

function handleDrop(e) {
    e.preventDefault();
    uploadZone.classList.remove('dragover');
    
    const files = Array.from(e.dataTransfer.files);
    processFiles(files);
}

function handleFileSelect(e) {
    const files = Array.from(e.target.files);
    processFiles(files);
}

function processFiles(files) {
    // Filter allowed file types
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 
                         'video/mp4', 'video/avi', 'video/mov', 'video/webm', 'video/x-msvideo'];
    
    const validFiles = files.filter(file => {
        const isAllowedType = allowedTypes.some(type => 
            file.type === type || file.type.startsWith(type.split('/')[0])
        );
        const isWithinSizeLimit = file.size <= 16 * 1024 * 1024; // 16MB
        
        if (!isAllowedType) {
            console.log(`File ${file.name} rejected - type: ${file.type}`);
        }
        if (!isWithinSizeLimit) {
            console.log(`File ${file.name} rejected - size: ${file.size} bytes`);
        }
        
        return isAllowedType && isWithinSizeLimit;
    });
    
    if (validFiles.length === 0) {
        showNotification('Please select valid image or video files (max 16MB)', 'error');
        return;
    }
    
    if (validFiles.length < files.length) {
        showNotification(`${files.length - validFiles.length} file(s) were rejected due to type or size restrictions`, 'warning');
    }
    
    selectedFiles = [...selectedFiles, ...validFiles];
    updateFilePreview();
}

function updateFilePreview() {
    if (selectedFiles.length === 0) {
        filePreview.style.display = 'none';
        return;
    }
    
    filePreview.style.display = 'block';
    previewGrid.innerHTML = '';
    
    selectedFiles.forEach((file, index) => {
        const previewItem = createPreviewItem(file, index);
        previewGrid.appendChild(previewItem);
    });
    
    // Animate preview appearance
    filePreview.classList.add('fade-in');
}

function createPreviewItem(file, index) {
    const item = document.createElement('div');
    item.className = 'preview-item';
    
    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-file';
    removeBtn.innerHTML = '×';
    removeBtn.onclick = () => removeFile(index);
    
    if (file.type.startsWith('image/')) {
        const img = document.createElement('img');
        const reader = new FileReader();
        reader.onload = (e) => {
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
        item.appendChild(img);
    } else if (file.type.startsWith('video/')) {
        const video = document.createElement('video');
        const reader = new FileReader();
        reader.onload = (e) => {
            video.src = e.target.result;
            video.controls = false;
            video.muted = true;
        };
        reader.readAsDataURL(file);
        item.appendChild(video);
        
        // Add video icon overlay
        const videoIcon = document.createElement('div');
        videoIcon.style.position = 'absolute';
        videoIcon.style.top = '50%';
        videoIcon.style.left = '50%';
        videoIcon.style.transform = 'translate(-50%, -50%)';
        videoIcon.style.color = 'white';
        videoIcon.style.fontSize = '2rem';
        videoIcon.innerHTML = '<i class="fas fa-play-circle"></i>';
        item.appendChild(videoIcon);
    }
    
    item.appendChild(removeBtn);
    return item;
}

function removeFile(index) {
    selectedFiles.splice(index, 1);
    updateFilePreview();
    
    if (selectedFiles.length === 0) {
        resultsContainer.style.display = 'none';
    }
}

function clearFiles() {
    selectedFiles = [];
    fileInput.value = '';
    updateFilePreview();
    resultsContainer.style.display = 'none';
}

// Analysis functions
async function analyzeFiles() {
    if (selectedFiles.length === 0) {
        showNotification('Please select files to analyze', 'warning');
        return;
    }
    
    showLoadingOverlay();
    
    try {
        const results = await performAnalysis();
        displayResults(results);
        showNotification('Analysis completed successfully!', 'success');
    } catch (error) {
        console.error('Analysis error:', error);
        showNotification('Analysis failed. Please try again.', 'error');
    } finally {
        hideLoadingOverlay();
    }
}

function showLoadingOverlay() {
    loadingOverlay.style.display = 'flex';
    updateLoadingProgress(0);
    
    // Simulate loading steps
    setTimeout(() => updateLoadingStep(1), 1000);
    setTimeout(() => updateLoadingStep(2), 2000);
    setTimeout(() => updateLoadingStep(3), 3000);
}

function hideLoadingOverlay() {
    loadingOverlay.style.display = 'none';
    resetLoadingSteps();
}

function updateLoadingProgress(percent) {
    progressFill.style.width = `${percent}%`;
}

function updateLoadingStep(step) {
    // Reset all steps
    document.querySelectorAll('.step').forEach((stepEl, index) => {
        stepEl.classList.remove('active');
        if (index < step) {
            stepEl.classList.add('completed');
        }
    });
    
    // Activate current step
    const currentStep = document.getElementById(`step${step}`);
    if (currentStep) {
        currentStep.classList.add('active');
    }
    
    // Update progress
    updateLoadingProgress((step / 3) * 100);
}

function resetLoadingSteps() {
    document.querySelectorAll('.step').forEach(step => {
        step.classList.remove('active', 'completed');
    });
    document.getElementById('step1').classList.add('active');
}

async function performAnalysis() {
    const results = [];
    
    // Process files in batches to avoid overwhelming the server
    const batchSize = 3;
    const batches = [];
    
    for (let i = 0; i < selectedFiles.length; i += batchSize) {
        batches.push(selectedFiles.slice(i, i + batchSize));
    }
    
    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        const batchResults = await analyzeBatch(batch);
        results.push(...batchResults);
        
        // Update progress
        const progress = ((batchIndex + 1) / batches.length) * 100;
        updateLoadingProgress(progress);
    }
    
    return results;
}

async function analyzeBatch(files) {
    const formData = new FormData();
    
    files.forEach(file => {
        formData.append('files', file);
        console.log(`Adding file to batch: ${file.name}, type: ${file.type}, size: ${file.size}`);
    });
    
    try {
        console.log('Sending batch request to /api/batch_detect');
        const response = await fetch('/api/batch_detect', {
            method: 'POST',
            body: formData
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('Server error:', errorText);
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('Batch response:', data);
        return data.results || [];
    } catch (error) {
        console.error('Batch analysis error:', error);
        // Return error results for each file in the batch
        return files.map(file => ({
            filename: file.name,
            status: 'error',
            error: error.message || 'Analysis failed'
        }));
    }
}

function displayResults(results) {
    resultsContainer.style.display = 'block';
    resultsGrid.innerHTML = '';
    
    results.forEach((result, index) => {
        const resultCard = createResultCard(result, index);
        resultsGrid.appendChild(resultCard);
    });
    
    // Animate results appearance
    resultsContainer.classList.add('slide-up');
    
    // Scroll to results
    setTimeout(() => {
        resultsContainer.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }, 500);
}

function createResultCard(result, index) {
    const card = document.createElement('div');
    card.className = 'result-card fade-in';
    
    if (result.status === 'error') {
        card.innerHTML = `
            <div class="result-header">
                <span class="result-filename">${result.filename}</span>
                <span class="result-badge error">Error</span>
            </div>
            <div class="error-message">
                <i class="fas fa-exclamation-triangle"></i>
                ${result.error || 'Analysis failed'}
            </div>
        `;
    } else {
        const isFake = result.prediction.class === 'Fake';
        const confidence = result.prediction.confidence;
        const isVideo = result.type === 'video';
        
        let cardHTML = `
            <div class="result-header">
                <span class="result-filename">
                    ${isVideo ? '<i class="fas fa-video"></i> ' : '<i class="fas fa-image"></i> '}
                    ${result.filename}
                </span>
                <span class="result-badge ${isFake ? 'fake' : 'real'}">
                    ${result.prediction.class}
                </span>
            </div>
            <div class="confidence-bars">
                <div class="confidence-bar">
                    <span class="confidence-label">Real</span>
                    <div class="confidence-progress">
                        <div class="confidence-fill real" style="width: ${(confidence.real * 100).toFixed(1)}%"></div>
                    </div>
                    <span class="confidence-value">${(confidence.real * 100).toFixed(1)}%</span>
                </div>
                <div class="confidence-bar">
                    <span class="confidence-label">Fake</span>
                    <div class="confidence-progress">
                        <div class="confidence-fill fake" style="width: ${(confidence.fake * 100).toFixed(1)}%"></div>
                    </div>
                    <span class="confidence-value">${(confidence.fake * 100).toFixed(1)}%</span>
                </div>
            </div>
        `;
        
        // Add frame analysis for videos
        if (isVideo && result.frame_analysis && result.frame_analysis.length > 0) {
            cardHTML += `
                <div class="video-frame-analysis">
                    <h4 style="margin: 1rem 0 0.5rem 0; font-size: 0.875rem; color: #64748b;">
                        <i class="fas fa-film"></i> Frame Analysis (${result.frame_analysis.length} frames)
                    </h4>
                    <div class="frame-results">
                        ${result.frame_analysis.map((frame, idx) => `
                            <div class="frame-result" style="
                                display: flex;
                                justify-content: space-between;
                                padding: 0.5rem;
                                background: #f8fafc;
                                border-radius: 0.375rem;
                                margin-bottom: 0.5rem;
                                font-size: 0.875rem;
                            ">
                                <span style="color: #475569;">Frame ${frame.frame}</span>
                                <span style="font-weight: 600; color: ${frame.prediction.class === 'Fake' ? '#ef4444' : '#10b981'};">
                                    ${frame.prediction.class} (${(frame.prediction.confidence[frame.prediction.class.toLowerCase()] * 100).toFixed(1)}%)
                                </span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        card.innerHTML = cardHTML;
    }
    
    // Add animation delay
    card.style.animationDelay = `${index * 0.1}s`;
    
    return card;
}

// Utility functions
function scrollToUpload() {
    const uploadSection = document.getElementById('upload');
    if (uploadSection) {
        uploadSection.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }
}

function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <i class="fas ${getNotificationIcon(type)}"></i>
            <span>${message}</span>
        </div>
        <button class="notification-close" onclick="this.parentElement.remove()">
            <i class="fas fa-times"></i>
        </button>
    `;
    
    // Add styles
    notification.style.cssText = `
        position: fixed;
        top: 2rem;
        right: 2rem;
        background: white;
        border-radius: 0.5rem;
        box-shadow: var(--shadow-lg);
        border-left: 4px solid ${getNotificationColor(type)};
        padding: 1rem;
        z-index: 3000;
        min-width: 300px;
        animation: slideInRight 0.3s ease;
    `;
    
    document.body.appendChild(notification);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        if (notification.parentElement) {
            notification.remove();
        }
    }, 5000);
}

function getNotificationIcon(type) {
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };
    return icons[type] || icons.info;
}

function getNotificationColor(type) {
    const colors = {
        success: '#10b981',
        error: '#ef4444',
        warning: '#f59e0b',
        info: '#3b82f6'
    };
    return colors[type] || colors.info;
}

// Model status check
async function checkModelStatus() {
    try {
        const response = await fetch('/api/health');
        const data = await response.json();
        
        if (data.model_loaded) {
            console.log('Model is ready for analysis');
        } else {
            console.warn('Model not loaded. Using demo mode.');
            showNotification('Model loading in progress. Demo mode active.', 'warning');
        }
    } catch (error) {
        console.error('Failed to check model status:', error);
        showNotification('Connection issue. Demo mode active.', 'warning');
    }
}

// Add CSS for notifications
const notificationStyles = `
    <style>
        @keyframes slideInRight {
            from {
                transform: translateX(100%);
                opacity: 0;
            }
            to {
                transform: translateX(0);
                opacity: 1;
            }
        }
        
        .notification-content {
            display: flex;
            align-items: center;
            gap: 0.75rem;
        }
        
        .notification-close {
            position: absolute;
            top: 0.5rem;
            right: 0.5rem;
            background: none;
            border: none;
            color: #64748b;
            cursor: pointer;
            padding: 0.25rem;
            border-radius: 0.25rem;
            transition: color 0.2s ease;
        }
        
        .notification-close:hover {
            color: #1e293b;
        }
    </style>
`;

// Add notification styles to head
if (!document.querySelector('#notification-styles')) {
    const styleElement = document.createElement('div');
    styleElement.id = 'notification-styles';
    styleElement.innerHTML = notificationStyles;
    document.head.appendChild(styleElement);
}

// Handle page visibility changes
document.addEventListener('visibilitychange', function() {
    if (document.hidden) {
        // Page is hidden, pause any ongoing analysis
        if (currentAnalysis) {
            console.log('Analysis paused - page hidden');
        }
    } else {
        // Page is visible, resume if needed
        console.log('Page visible - analysis can resume');
    }
});

// Handle beforeunload to warn about ongoing analysis
window.addEventListener('beforeunload', function(e) {
    if (currentAnalysis) {
        e.preventDefault();
        e.returnValue = 'Analysis is in progress. Are you sure you want to leave?';
        return e.returnValue;
    }
});

// Export functions for global access
window.scrollToUpload = scrollToUpload;
window.analyzeFiles = analyzeFiles;
window.clearFiles = clearFiles;
window.removeFile = removeFile;