import React, { useRef, useState, useEffect } from 'react';
import { 
  Camera, 
  RotateCw, 
  Video, 
  VideoOff, 
  Maximize2, 
  Minimize2, 
  RefreshCw, 
  Eye, 
  Sliders, 
  Image as ImageIcon,
  Lock, 
  Unlock, 
  Move,
  Download,
  Mic,
  MicOff,
  Sparkles,
  HelpCircle,
  Play,
  Square,
  ChevronUp,
  ChevronDown,
  Layers,
  Undo
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ImageSettings, RecordingMode, SampleImage } from '../types';
import { SAMPLE_IMAGES } from '../data/samples';

export default function CameraViewer() {
  // --- STATE ---
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeCameraId, setActiveCameraId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [permissionGranted, setPermissionGranted] = useState<boolean>(false);
  const [isRequestingPermission, setIsRequestingPermission] = useState<boolean>(false);

  // Reference Image State
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>('');
  const [loadedImageElement, setLoadedImageElement] = useState<HTMLImageElement | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');

  // Image Transformations
  const [settings, setSettings] = useState<ImageSettings>({
    opacity: 0.5,
    scale: 1.0,
    rotation: 0,
    translateX: 0,
    translateY: 0,
    isFlippedH: false,
    isFlippedV: false,
    filter: 'none'
  });
  
  // Blend Mode for Overlay
  const [blendMode, setBlendMode] = useState<string>('normal');

  // Lock transforms
  const [isLocked, setIsLocked] = useState<boolean>(false);

  // Panel Tabs / Views
  const [activeTab, setActiveTab] = useState<'adjust' | 'templates' | 'record' | 'help'>('templates');
  const [isControlsExpanded, setIsControlsExpanded] = useState<boolean>(true);

  // Recording State
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recordingMode, setRecordingMode] = useState<RecordingMode>('composite');
  const [isMicMuted, setIsMicMuted] = useState<boolean>(true);
  const [recordedChunks, setRecordedChunks] = useState<Blob[]>([]);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [recordingDuration, setRecordingDuration] = useState<number>(0);

  // Dragging state (Direct screen panning)
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const offsetStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // --- REFS ---
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const compositeLoopRef = useRef<number | null>(null);

  // --- CAMERA ACCESS ---
  const getCameras = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(device => device.kind === 'videoinput');
      setCameras(videoDevices);
      
      // Default to rear camera if available
      if (videoDevices.length > 0) {
        const rearCamera = videoDevices.find(device => 
          device.label.toLowerCase().includes('back') || 
          device.label.toLowerCase().includes('environment') ||
          device.label.toLowerCase().includes('rear')
        );
        setActiveCameraId(rearCamera ? rearCamera.deviceId : videoDevices[0].deviceId);
      }
    } catch (err) {
      console.error('Error listing cameras:', err);
    }
  };

  const startCamera = async (deviceId: string) => {
    // Stop any existing stream
    stopCamera();

    const constraints: MediaStreamConstraints = {
      video: deviceId 
        ? { deviceId: { exact: deviceId } } 
        : { facingMode: { ideal: 'environment' } }, // Prefer back camera by default
      audio: true // Request audio track so we can use it if unmuted
    };

    setIsRequestingPermission(true);
    setCameraError(null);

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(mediaStream);
      setPermissionGranted(true);
      
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      
      // Refresh list of cameras now that permission is granted
      await getCameras();
    } catch (err: any) {
      console.error('Error accessing camera:', err);
      // Try again without audio in case microphone permission is blocked or unavailable
      try {
        const videoOnlyStream = await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }
        });
        setStream(videoOnlyStream);
        setPermissionGranted(true);
        if (videoRef.current) {
          videoRef.current.srcObject = videoOnlyStream;
        }
        await getCameras();
      } catch (innerErr: any) {
        setCameraError(
          'Could not access camera. Please ensure permissions are granted and no other app is using the camera.'
        );
      }
    } finally {
      setIsRequestingPermission(false);
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  useEffect(() => {
    // Start camera on mount
    startCamera('');
    return () => {
      stopCamera();
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (compositeLoopRef.current) cancelAnimationFrame(compositeLoopRef.current);
    };
  }, []);

  // Watch camera selection change
  useEffect(() => {
    if (activeCameraId && permissionGranted) {
      startCamera(activeCameraId);
    }
  }, [activeCameraId]);

  // --- IMAGE PRE-LOADING ---
  // Load standard HTMLImageElement from base64/URL so it can be easily drawn on canvas for recording.
  useEffect(() => {
    if (!imageSrc) {
      setLoadedImageElement(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous'; // Prevent canvas tainted issue for external templates if any
    img.onload = () => {
      setLoadedImageElement(img);
    };
    img.src = imageSrc;
  }, [imageSrc]);

  // Set default sample image on mount
  useEffect(() => {
    if (SAMPLE_IMAGES.length > 0 && !imageSrc) {
      handleSelectTemplate(SAMPLE_IMAGES[0]);
    }
  }, []);

  const handleSelectTemplate = (template: SampleImage) => {
    setImageSrc(template.url);
    setImageName(template.name);
    setSelectedTemplateId(template.id);
    // Reset transforms to fit nicely
    setSettings(prev => ({
      ...prev,
      scale: 1.0,
      rotation: 0,
      translateX: 0,
      translateY: 0,
      isFlippedH: false,
      isFlippedV: false
    }));
  };

  // --- FILE UPLOAD ---
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setImageSrc(event.target.result as string);
          setImageName(file.name);
          setSelectedTemplateId('custom');
          // Reset transforms
          setSettings(prev => ({
            ...prev,
            scale: 1.0,
            rotation: 0,
            translateX: 0,
            translateY: 0,
            isFlippedH: false,
            isFlippedV: false
          }));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // --- DRAG GESTURES FOR IMAGE ADJUSTMENT ---
  const handleMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
    if (isLocked || !imageSrc) return;
    setIsDragging(true);
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    dragStart.current = { x: clientX, y: clientY };
    offsetStart.current = { x: settings.translateX, y: settings.translateY };
  };

  const handleMouseMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDragging || isLocked || !imageSrc) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    const deltaX = clientX - dragStart.current.x;
    const deltaY = clientY - dragStart.current.y;
    
    setSettings(prev => ({
      ...prev,
      translateX: offsetStart.current.x + deltaX,
      translateY: offsetStart.current.y + deltaY
    }));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // --- RECORDING SYSTEM ---
  // Composite canvas drawing loop
  const drawCompositeFrame = () => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size to match the video feed's aspect ratio/resolution
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
    }

    // 1. Draw video background
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // 2. Draw overlay image (only if recording mode is 'composite' and we have a loaded image)
    if (recordingMode === 'composite' && loadedImageElement && imageSrc) {
      ctx.save();
      
      // Calculate drawing dimensions to maintain aspect ratio and fit nicely
      const canvasAspect = canvas.width / canvas.height;
      const imgAspect = loadedImageElement.width / loadedImageElement.height;
      
      let drawWidth = canvas.width;
      let drawHeight = canvas.height;

      if (imgAspect > canvasAspect) {
        // Image is wider than canvas
        drawWidth = canvas.width;
        drawHeight = canvas.width / imgAspect;
      } else {
        // Image is taller than canvas
        drawHeight = canvas.height;
        drawWidth = canvas.height * imgAspect;
      }

      // Apply transformations centered in the canvas
      ctx.translate(canvas.width / 2 + settings.translateX, canvas.height / 2 + settings.translateY);
      ctx.rotate((settings.rotation * Math.PI) / 180);

      let scaleX = settings.scale;
      let scaleY = settings.scale;
      if (settings.isFlippedH) scaleX *= -1;
      if (settings.isFlippedV) scaleY *= -1;
      ctx.scale(scaleX, scaleY);

      // Apply Filter Effects
      if (settings.filter === 'grayscale') {
        ctx.filter = 'grayscale(100%)';
      } else if (settings.filter === 'invert') {
        ctx.filter = 'invert(100%)';
      } else if (settings.filter === 'high-contrast') {
        ctx.filter = 'contrast(250%) grayscale(100%)';
      } else if (settings.filter === 'outline') {
        ctx.filter = 'contrast(400%) invert(100%) grayscale(100%)';
      } else {
        ctx.filter = 'none';
      }

      // Set global alpha for opacity
      ctx.globalAlpha = settings.opacity;

      // Handle blend mode
      if (blendMode === 'difference') {
        ctx.globalCompositeOperation = 'difference';
      } else if (blendMode === 'multiply') {
        ctx.globalCompositeOperation = 'multiply';
      } else if (blendMode === 'screen') {
        ctx.globalCompositeOperation = 'screen';
      } else {
        ctx.globalCompositeOperation = 'source-over';
      }

      // Draw centered
      ctx.drawImage(
        loadedImageElement, 
        -drawWidth / 2, 
        -drawHeight / 2, 
        drawWidth, 
        drawHeight
      );

      ctx.restore();
    }

    // Keep running drawing loop if recording or if composite view is selected
    if (recordingState === 'recording') {
      compositeLoopRef.current = requestAnimationFrame(drawCompositeFrame);
    }
  };

  const startRecording = async () => {
    setRecordedChunks([]);
    setRecordedVideoUrl(null);
    setRecordingDuration(0);

    const videoEl = videoRef.current;
    if (!videoEl || !stream) {
      alert("Camera stream is not active yet.");
      return;
    }

    let mediaStreamToRecord: MediaStream;

    try {
      if (recordingMode === 'composite') {
        // Run canvas compositor
        canvasRef.current!.width = videoEl.videoWidth || 1280;
        canvasRef.current!.height = videoEl.videoHeight || 720;
        
        // Start composite rendering loop
        setRecordingState('recording');
        setTimeout(() => {
          drawCompositeFrame();
        }, 100);

        // Capture canvas stream (30 frames per second)
        const canvasStream = canvasRef.current!.captureStream(30);
        
        // Setup audio: get microphone tracks if unmuted
        const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
        
        if (!isMicMuted) {
          try {
            const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            tracks.push(...micStream.getAudioTracks());
          } catch (micErr) {
            console.warn('Microphone access denied or unavailable. Recording video only.', micErr);
          }
        }

        mediaStreamToRecord = new MediaStream(tracks);
      } else {
        // Record only raw camera stream
        const tracks: MediaStreamTrack[] = [...stream.getVideoTracks()];
        
        if (!isMicMuted) {
          try {
            const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            tracks.push(...micStream.getAudioTracks());
          } catch (micErr) {
            console.warn('Microphone access denied or unavailable.', micErr);
          }
        }
        
        mediaStreamToRecord = new MediaStream(tracks);
        setRecordingState('recording');
      }

      // Initialize MediaRecorder
      let options = { mimeType: 'video/webm;codecs=vp9' };
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options = { mimeType: 'video/webm;codecs=vp8' };
      }
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options = { mimeType: 'video/webm' };
      }
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options = { mimeType: 'video/mp4' }; // Fallback for iOS
      }

      const recorder = new MediaRecorder(mediaStreamToRecord, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          setRecordedChunks(prev => [...prev, event.data]);
        }
      };

      recorder.onstop = () => {
        // Clean up loop
        if (compositeLoopRef.current) {
          cancelAnimationFrame(compositeLoopRef.current);
          compositeLoopRef.current = null;
        }
      };

      // Start recording and write every 1 second chunk
      recorder.start(1000);

      // Start timer
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);

    } catch (err) {
      console.error('Failed to start recording:', err);
      alert('Error starting video recording: ' + err);
      setRecordingState('idle');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recordingState === 'recording') {
      mediaRecorderRef.current.stop();
      
      // Stop timer
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      
      // Stop drawing loop
      if (compositeLoopRef.current) {
        cancelAnimationFrame(compositeLoopRef.current);
        compositeLoopRef.current = null;
      }

      // Stop any microphone tracks we requested specifically for recording
      if (mediaRecorderRef.current.stream) {
        mediaRecorderRef.current.stream.getTracks().forEach(track => {
          // Only stop tracks that are NOT part of the permanent view feed
          if (!stream?.getTracks().includes(track)) {
            track.stop();
          }
        });
      }

      setRecordingState('idle');
    }
  };

  // Compile chunks to video URL when chunks accumulate
  useEffect(() => {
    if (recordedChunks.length > 0 && recordingState === 'idle') {
      const blob = new Blob(recordedChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      setRecordedVideoUrl(url);
    }
  }, [recordedChunks, recordingState]);

  // Format seconds to MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // --- TRANSFORMATION CONVENIENCE ACTIONS ---
  const nudge = (direction: 'up' | 'down' | 'left' | 'right', amount = 10) => {
    if (isLocked) return;
    setSettings(prev => {
      switch (direction) {
        case 'up': return { ...prev, translateY: prev.translateY - amount };
        case 'down': return { ...prev, translateY: prev.translateY + amount };
        case 'left': return { ...prev, translateX: prev.translateX - amount };
        case 'right': return { ...prev, translateX: prev.translateX + amount };
      }
    });
  };

  const resetTransforms = () => {
    setSettings(prev => ({
      ...prev,
      scale: 1.0,
      rotation: 0,
      translateX: 0,
      translateY: 0,
      isFlippedH: false,
      isFlippedV: false
    }));
  };

  return (
    <div id="tracing-app-container" className="flex flex-col lg:flex-row h-screen w-full bg-[#0d0e12] font-sans text-gray-200 overflow-hidden">
      
      {/* LEFT: Live Trace Viewport (Takes max space) */}
      <div id="viewport-section" className="relative flex-1 flex items-center justify-center bg-[#090a0d] border-b lg:border-b-0 lg:border-r border-[#1e2230] overflow-hidden select-none">
        
        {/* Fullscreen Video + Overlay Panel */}
        <div 
          id="trace-stage"
          className="relative w-full h-full flex items-center justify-center cursor-move"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleMouseDown}
          onTouchMove={handleMouseMove}
          onTouchEnd={handleMouseUp}
        >
          {/* CAMERA FEED */}
          {permissionGranted ? (
            <video
              id="camera-feed-video"
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute w-full h-full object-cover pointer-events-none"
            />
          ) : (
            <div id="permission-fallback" className="flex flex-col items-center justify-center p-6 text-center z-10 max-w-md">
              <div className="w-16 h-16 rounded-full bg-amber-500/10 flex items-center justify-center border border-amber-500/30 text-amber-400 mb-4 animate-pulse">
                <Camera size={32} />
              </div>
              <h3 className="font-display text-xl font-bold text-white mb-2">Camera Access Required</h3>
              <p className="text-sm text-gray-400 mb-6 leading-relaxed">
                To trace drawings onto physical paper, we need to access your camera to create a live projection. 
              </p>
              <button
                id="grant-permission-btn"
                onClick={() => startCamera('')}
                disabled={isRequestingPermission}
                className="px-6 py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-gray-700 text-slate-950 font-bold rounded-xl shadow-lg transition-all flex items-center gap-2 cursor-pointer text-sm font-display tracking-wide"
              >
                {isRequestingPermission ? (
                  <>
                    <RefreshCw className="animate-spin" size={18} />
                    Authorizing...
                  </>
                ) : (
                  <>
                    <Camera size={18} />
                    Enable Camera Feed
                  </>
                )}
              </button>
              {cameraError && (
                <p className="text-xs text-red-400 mt-4 border border-red-500/20 bg-red-500/5 p-3 rounded-lg">
                  {cameraError}
                </p>
              )}
            </div>
          )}

          {/* OVERLAY TRANSLUCENT REFERENCE IMAGE */}
          {imageSrc && permissionGranted && (
            <div
              id="reference-image-overlay"
              style={{
                transform: `translate(${settings.translateX}px, ${settings.translateY}px) rotate(${settings.rotation}deg) scale(${settings.scale * (settings.isFlippedH ? -1 : 1)}, ${settings.scale * (settings.isFlippedV ? -1 : 1)})`,
                opacity: settings.opacity,
                mixBlendMode: blendMode as any,
                filter: 
                  settings.filter === 'grayscale' ? 'grayscale(100%)' :
                  settings.filter === 'invert' ? 'invert(100%)' :
                  settings.filter === 'high-contrast' ? 'contrast(200%) grayscale(100%)' :
                  settings.filter === 'outline' ? 'contrast(300%) invert(100%) grayscale(100%)' : 'none',
                transition: isDragging ? 'none' : 'transform 0.1s ease-out'
              }}
              className="absolute pointer-events-none select-none max-w-full max-h-full flex items-center justify-center"
            >
              <img
                src={imageSrc}
                alt="Tracing Template"
                className="max-w-[85vw] max-h-[75vh] md:max-w-[70vw] md:max-h-[80vh] object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          {/* LIVE RECORDING FLASHING BEACON */}
          {recordingState === 'recording' && (
            <div id="recording-active-indicator" className="absolute top-6 left-6 flex items-center gap-3 bg-red-600/90 backdrop-blur text-white px-3 py-1.5 rounded-full z-20 text-xs font-mono font-medium shadow-lg animate-pulse border border-red-500">
              <span className="w-2.5 h-2.5 rounded-full bg-white block animate-ping"></span>
              REC {formatTime(recordingDuration)}
            </div>
          )}

          {/* QUICK FLOATING TOGGLE LOCK BUTTON */}
          {imageSrc && permissionGranted && (
            <button
              id="floating-lock-btn"
              onClick={() => setIsLocked(!isLocked)}
              className={`absolute top-6 right-6 p-3 rounded-full backdrop-blur border z-20 shadow-lg cursor-pointer transition-all ${
                isLocked 
                  ? 'bg-amber-500 border-amber-400 text-slate-950' 
                  : 'bg-[#12141c]/80 border-[#2b3045] text-gray-300 hover:text-white'
              }`}
              title={isLocked ? 'Reference Lock Active (Click to unlock)' : 'Lock positions to start drawing'}
            >
              {isLocked ? <Lock size={20} /> : <Unlock size={20} />}
            </button>
          )}

          {/* HELPFUL CORNER WATERMARK/TOOLTIP */}
          <div id="floating-instructions" className="absolute bottom-6 left-6 hidden sm:flex items-center gap-2 px-3 py-1.5 bg-[#12141c]/80 backdrop-blur rounded-full text-[11px] text-gray-400 border border-[#2b3045] pointer-events-none z-10 font-mono">
            <Move size={12} className="text-amber-500" />
            <span>Drag anywhere to shift template • Pinch/Slider to zoom</span>
          </div>
        </div>

        {/* COMPOSITE DRAWING CANVAS (Hidden, used as media source for combined recording) */}
        <canvas ref={canvasRef} className="hidden" />
      </div>

      {/* RIGHT: Multi-functional Artist Control Panel */}
      <div 
        id="control-panel"
        className={`w-full lg:w-[420px] bg-[#12141c] flex flex-col transition-all duration-300 border-t lg:border-t-0 border-[#1e2230] z-30 select-none ${
          isControlsExpanded ? 'h-[65vh] lg:h-full' : 'h-[60px] lg:h-full lg:w-[60px]'
        }`}
      >
        {/* Toggle Panel Header */}
        <div id="panel-header" className="flex items-center justify-between px-5 h-[60px] border-b border-[#1e2230] flex-shrink-0 bg-[#161922]">
          <div className="flex items-center gap-2.5">
            <Sparkles size={18} className="text-amber-500" />
            <h1 className="font-display text-base font-bold text-white tracking-wide">
              Tracer Pro
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Quick reset templates */}
            <button
              id="panel-reset-all-btn"
              onClick={resetTransforms}
              className="p-1.5 hover:bg-[#252a3a] rounded-lg text-gray-400 hover:text-white transition-colors cursor-pointer"
              title="Reset transformations to center"
            >
              <Undo size={16} />
            </button>
            <button
              id="panel-toggle-height-btn"
              onClick={() => setIsControlsExpanded(!isControlsExpanded)}
              className="p-1.5 hover:bg-[#252a3a] rounded-lg text-gray-400 hover:text-white transition-colors lg:hidden cursor-pointer"
            >
              {isControlsExpanded ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
            </button>
          </div>
        </div>

        {/* Main Panel Content */}
        {isControlsExpanded && (
          <div id="panel-content-area" className="flex-1 flex flex-col overflow-y-auto">
            
            {/* Navigation Tabs */}
            <div id="panel-tabs" className="grid grid-cols-4 border-b border-[#1e2230] bg-[#161922] text-xs font-medium sticky top-0 z-10">
              <button
                id="tab-templates"
                onClick={() => setActiveTab('templates')}
                className={`py-3 text-center border-b-2 transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  activeTab === 'templates' 
                    ? 'border-amber-500 text-white bg-[#1a1e2a]' 
                    : 'border-transparent text-gray-400 hover:text-white hover:bg-[#1a1e2a]/50'
                }`}
              >
                <ImageIcon size={14} />
                <span>Stencil</span>
              </button>
              <button
                id="tab-adjust"
                onClick={() => setActiveTab('adjust')}
                className={`py-3 text-center border-b-2 transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  activeTab === 'adjust' 
                    ? 'border-amber-500 text-white bg-[#1a1e2a]' 
                    : 'border-transparent text-gray-400 hover:text-white hover:bg-[#1a1e2a]/50'
                }`}
              >
                <Sliders size={14} />
                <span>Adjust</span>
              </button>
              <button
                id="tab-record"
                onClick={() => setActiveTab('record')}
                className={`py-3 text-center border-b-2 transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  activeTab === 'record' 
                    ? 'border-amber-500 text-white bg-[#1a1e2a]' 
                    : 'border-transparent text-gray-400 hover:text-white hover:bg-[#1a1e2a]/50'
                }`}
              >
                <Video size={14} />
                <span>Record</span>
              </button>
              <button
                id="tab-help"
                onClick={() => setActiveTab('help')}
                className={`py-3 text-center border-b-2 transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  activeTab === 'help' 
                    ? 'border-amber-500 text-white bg-[#1a1e2a]' 
                    : 'border-transparent text-gray-400 hover:text-white hover:bg-[#1a1e2a]/50'
                }`}
              >
                <HelpCircle size={14} />
                <span>Guide</span>
              </button>
            </div>

            {/* TAB CONTAINER */}
            <div id="tab-body" className="p-5 flex-1 flex flex-col">
              
              <AnimatePresence mode="wait">
                {/* 1. STENCIL SELECTOR & FILE UPLOADER */}
                {activeTab === 'templates' && (
                  <motion.div
                    key="templates-tab"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className="space-y-6 flex-1 flex flex-col"
                  >
                    {/* File Upload Trigger */}
                    <div id="custom-file-uploader" className="border-2 border-dashed border-[#2b3045] hover:border-amber-500/50 rounded-xl p-5 text-center transition-all cursor-pointer relative bg-[#171a25]/40 hover:bg-[#171a25]/80 group">
                      <input
                        id="stencil-file-input"
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      <div className="flex flex-col items-center">
                        <div className="w-10 h-10 rounded-full bg-[#1e2230] group-hover:bg-amber-500/10 text-gray-400 group-hover:text-amber-400 flex items-center justify-center transition-colors mb-3">
                          <ImageIcon size={20} />
                        </div>
                        <p className="text-xs font-semibold text-white mb-1">
                          Upload Custom Picture
                        </p>
                        <p className="text-[10px] text-gray-400">
                          Supports PNG, JPG, JPEG, and SVGs
                        </p>
                      </div>
                    </div>

                    {/* Pre-packaged Templates Grid */}
                    <div id="stencil-library" className="flex-1 flex flex-col">
                      <h3 className="text-xs font-mono font-medium text-amber-500 uppercase tracking-widest mb-3">
                        Tracing Templates
                      </h3>
                      
                      <div id="stencil-grid" className="grid grid-cols-2 gap-3 max-h-[220px] lg:max-h-none overflow-y-auto pr-1">
                        {SAMPLE_IMAGES.map((template) => (
                          <button
                            id={`template-${template.id}`}
                            key={template.id}
                            onClick={() => handleSelectTemplate(template)}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col items-center bg-[#171a25]/60 hover:bg-[#1d2232] ${
                              selectedTemplateId === template.id 
                                ? 'border-amber-500 ring-1 ring-amber-500' 
                                : 'border-[#252a3d] hover:border-[#3a425f]'
                            }`}
                          >
                            <div className="w-full h-24 bg-white/95 rounded-lg mb-2 p-2 flex items-center justify-center overflow-hidden">
                              <img 
                                src={template.url} 
                                alt={template.name} 
                                className="max-w-full max-h-full object-contain filter drop-shadow-md"
                              />
                            </div>
                            <span className="text-xs font-medium text-white truncate w-full text-center">
                              {template.name}
                            </span>
                            <span className="text-[9px] text-gray-400 mt-0.5 uppercase tracking-wide">
                              {template.category}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* File Status indicator */}
                    {imageSrc && (
                      <div id="active-image-card" className="bg-[#171a25] border border-[#252a3d] rounded-xl p-3 flex items-center justify-between">
                        <div className="flex items-center gap-2.5 truncate">
                          <div className="w-8 h-8 rounded bg-white flex items-center justify-center p-1 flex-shrink-0">
                            <img src={imageSrc} alt="" className="max-w-full max-h-full object-contain" />
                          </div>
                          <div className="truncate text-left">
                            <p className="text-xs font-semibold text-white truncate max-w-[180px]">
                              {imageName || "Tracing Template"}
                            </p>
                            <p className="text-[10px] text-gray-400">
                              Ready for tracing
                            </p>
                          </div>
                        </div>
                        <button
                          id="active-image-clear-btn"
                          onClick={() => {
                            setImageSrc(null);
                            setImageName('');
                            setSelectedTemplateId('');
                          }}
                          className="text-[10px] text-red-400 hover:text-red-300 font-mono tracking-wide px-2 py-1 rounded bg-red-400/5 hover:bg-red-400/10 cursor-pointer border border-red-500/20"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* 2. IMAGE TRANSFORMATIONS / ADJUSTMENTS */}
                {activeTab === 'adjust' && (
                  <motion.div
                    key="adjust-tab"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className="space-y-6"
                  >
                    {!imageSrc ? (
                      <div id="adjust-empty-state" className="text-center py-8 text-gray-400 space-y-2">
                        <Sliders size={28} className="mx-auto text-[#2b3045]" />
                        <p className="text-xs">Select a stencil or upload a picture first to calibrate alignment controls.</p>
                      </div>
                    ) : (
                      <>
                        {/* Lock Warning */}
                        {isLocked && (
                          <div id="adjustments-locked-warning" className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-lg text-xs text-amber-300 flex items-center gap-2.5">
                            <Lock size={14} className="flex-shrink-0" />
                            <span>Calibration is locked to protect your tracing alignment. Unlock to adjust.</span>
                          </div>
                        )}

                        <div className={`${isLocked ? 'opacity-40 pointer-events-none' : ''} space-y-5`}>
                          
                          {/* Opacity Control */}
                          <div id="control-opacity" className="space-y-1.5 text-left">
                            <div className="flex justify-between items-center text-xs">
                              <label className="text-gray-300 font-medium">Template Opacity</label>
                              <span className="font-mono text-amber-500 font-semibold">
                                {Math.round(settings.opacity * 100)}%
                              </span>
                            </div>
                            <input
                              id="slider-opacity"
                              type="range"
                              min="0"
                              max="1"
                              step="0.01"
                              value={settings.opacity}
                              onChange={(e) => setSettings(prev => ({ ...prev, opacity: parseFloat(e.target.value) }))}
                              className="w-full accent-amber-500 h-1 bg-[#1e2230] rounded-lg cursor-pointer"
                            />
                          </div>

                          {/* Scale / Zoom Control */}
                          <div id="control-scale" className="space-y-1.5 text-left">
                            <div className="flex justify-between items-center text-xs">
                              <label className="text-gray-300 font-medium">Scale Multiplier</label>
                              <span className="font-mono text-amber-500 font-semibold">
                                {settings.scale.toFixed(2)}x
                              </span>
                            </div>
                            <input
                              id="slider-scale"
                              type="range"
                              min="0.2"
                              max="4.0"
                              step="0.05"
                              value={settings.scale}
                              onChange={(e) => setSettings(prev => ({ ...prev, scale: parseFloat(e.target.value) }))}
                              className="w-full accent-amber-500 h-1 bg-[#1e2230] rounded-lg cursor-pointer"
                            />
                          </div>

                          {/* Rotation Angle */}
                          <div id="control-rotation" className="space-y-1.5 text-left">
                            <div className="flex justify-between items-center text-xs">
                              <label className="text-gray-300 font-medium">Rotation Angle</label>
                              <span className="font-mono text-amber-500 font-semibold">
                                {settings.rotation}°
                              </span>
                            </div>
                            <input
                              id="slider-rotation"
                              type="range"
                              min="-180"
                              max="180"
                              step="1"
                              value={settings.rotation}
                              onChange={(e) => setSettings(prev => ({ ...prev, rotation: parseInt(e.target.value) }))}
                              className="w-full accent-amber-500 h-1 bg-[#1e2230] rounded-lg cursor-pointer"
                            />
                          </div>

                          {/* Quick Orientation flips & Filters */}
                          <div id="control-flips-filters" className="grid grid-cols-2 gap-4">
                            {/* Horizontal Mirror */}
                            <div className="space-y-1 text-left">
                              <span className="text-[11px] text-gray-400 font-mono uppercase tracking-wider block">Mirroring</span>
                              <div className="flex gap-1.5">
                                <button
                                  id="flip-horizontal-btn"
                                  onClick={() => setSettings(prev => ({ ...prev, isFlippedH: !prev.isFlippedH }))}
                                  className={`flex-1 py-2 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                                    settings.isFlippedH 
                                      ? 'bg-amber-500 border-amber-400 text-slate-950' 
                                      : 'border-[#252a3d] bg-[#171a25]/40 text-gray-300 hover:text-white hover:bg-[#1d2232]'
                                  }`}
                                >
                                  Flip Horiz
                                </button>
                                <button
                                  id="flip-vertical-btn"
                                  onClick={() => setSettings(prev => ({ ...prev, isFlippedV: !prev.isFlippedV }))}
                                  className={`flex-1 py-2 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                                    settings.isFlippedV 
                                      ? 'bg-amber-500 border-amber-400 text-slate-950' 
                                      : 'border-[#252a3d] bg-[#171a25]/40 text-gray-300 hover:text-white hover:bg-[#1d2232]'
                                  }`}
                                >
                                  Flip Vert
                                </button>
                              </div>
                            </div>

                            {/* Center Align Trigger */}
                            <div className="space-y-1 text-left">
                              <span className="text-[11px] text-gray-400 font-mono uppercase tracking-wider block">Positioning</span>
                              <button
                                id="re-center-template-btn"
                                onClick={resetTransforms}
                                className="w-full py-2 bg-[#171a25]/40 hover:bg-[#1d2232] border border-[#252a3d] text-gray-300 hover:text-white text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <RefreshCw size={13} />
                                Reset Center
                              </button>
                            </div>
                          </div>

                          {/* Fine-Tuning Calibration D-PAD / Joystick */}
                          <div id="nudge-joystick" className="bg-[#171a25]/50 border border-[#202434] p-4 rounded-xl flex flex-col items-center">
                            <span className="text-[10px] text-gray-400 font-mono uppercase tracking-wider self-start mb-3">
                              Precision Nudge Controls
                            </span>
                            
                            <div className="relative w-32 h-32 flex items-center justify-center bg-[#10121a] rounded-full border border-[#252a3d]">
                              {/* D-Pad Buttons */}
                              <button
                                id="nudge-up-btn"
                                onClick={() => nudge('up', 5)}
                                className="absolute top-2 w-10 h-8 flex items-center justify-center bg-[#1e2231] hover:bg-[#2b3147] border border-[#30374e] rounded-md text-gray-300 hover:text-white transition-colors cursor-pointer"
                              >
                                ▲
                              </button>
                              <button
                                id="nudge-left-btn"
                                onClick={() => nudge('left', 5)}
                                className="absolute left-2 w-8 h-10 flex items-center justify-center bg-[#1e2231] hover:bg-[#2b3147] border border-[#30374e] rounded-md text-gray-300 hover:text-white transition-colors cursor-pointer"
                              >
                                ◀
                              </button>
                              <button
                                id="nudge-right-btn"
                                onClick={() => nudge('right', 5)}
                                className="absolute right-2 w-8 h-10 flex items-center justify-center bg-[#1e2231] hover:bg-[#2b3147] border border-[#30374e] rounded-md text-gray-300 hover:text-white transition-colors cursor-pointer"
                              >
                                ▶
                              </button>
                              <button
                                id="nudge-down-btn"
                                onClick={() => nudge('down', 5)}
                                className="absolute bottom-2 w-10 h-8 flex items-center justify-center bg-[#1e2231] hover:bg-[#2b3147] border border-[#30374e] rounded-md text-gray-300 hover:text-white transition-colors cursor-pointer"
                              >
                                ▼
                              </button>
                              <div className="w-8 h-8 rounded-full bg-[#161822] border border-amber-500/20 flex items-center justify-center text-[10px] text-amber-500/60 font-mono font-medium">
                                PAD
                              </div>
                            </div>
                          </div>

                          {/* Image Render Filters & Mixing Styles */}
                          <div id="image-styling-filters" className="space-y-4 pt-2 border-t border-[#1e2230]">
                            {/* Stencil Contrast Filter */}
                            <div className="space-y-1 text-left">
                              <span className="text-[11px] text-gray-400 font-mono uppercase tracking-wider block">Visual Filters</span>
                              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                                {[
                                  { value: 'none', label: 'Normal' },
                                  { value: 'grayscale', label: 'Grayscale' },
                                  { value: 'invert', label: 'Invert' },
                                  { value: 'high-contrast', label: 'High Cont' },
                                  { value: 'outline', label: 'Outlines' }
                                ].map((filt) => (
                                  <button
                                    id={`filter-btn-${filt.value}`}
                                    key={filt.value}
                                    onClick={() => setSettings(prev => ({ ...prev, filter: filt.value as any }))}
                                    className={`py-1.5 px-1 font-semibold rounded transition-all cursor-pointer border ${
                                      settings.filter === filt.value 
                                        ? 'bg-amber-500 border-amber-400 text-slate-950' 
                                        : 'border-[#252a3d] bg-[#171a25]/40 text-gray-300 hover:text-white hover:bg-[#1d2232]'
                                    }`}
                                  >
                                    {filt.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Mix Blend Mode */}
                            <div className="space-y-1 text-left">
                              <span className="text-[11px] text-gray-400 font-mono uppercase tracking-wider block">Blend Mixing Style</span>
                              <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                                {[
                                  { value: 'normal', label: 'Layer' },
                                  { value: 'multiply', label: 'Multiply' },
                                  { value: 'screen', label: 'Screen' },
                                  { value: 'difference', label: 'Trace Guide' }
                                ].map((blend) => (
                                  <button
                                    id={`blend-btn-${blend.value}`}
                                    key={blend.value}
                                    onClick={() => setBlendMode(blend.value)}
                                    className={`py-1.5 px-0.5 font-semibold rounded transition-all cursor-pointer border ${
                                      blendMode === blend.value 
                                        ? 'bg-amber-500 border-amber-400 text-slate-950' 
                                        : 'border-[#252a3d] bg-[#171a25]/40 text-gray-300 hover:text-white hover:bg-[#1d2232]'
                                    }`}
                                    title={blend.value === 'difference' ? 'Difference mode highlights deviations: perfect for aligning hand drawing' : ''}
                                  >
                                    {blend.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                        </div>
                      </>
                    )}
                  </motion.div>
                )}

                {/* 3. SESSION CAPTURE & RECORDING */}
                {activeTab === 'record' && (
                  <motion.div
                    key="record-tab"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className="space-y-6"
                  >
                    {!permissionGranted ? (
                      <div id="record-no-camera" className="text-center py-8 text-gray-400 space-y-2">
                        <VideoOff size={28} className="mx-auto text-[#2b3045]" />
                        <p className="text-xs">Camera access is required to capture video trace sessions.</p>
                      </div>
                    ) : (
                      <>
                        {/* Recording Setup Controls */}
                        <div id="recording-setup" className="space-y-5 text-left">
                          
                          {/* Recording Mode Picker */}
                          <div className="space-y-1.5">
                            <label className="text-xs text-gray-300 font-medium">Recording Feed Output</label>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                id="rec-mode-composite"
                                onClick={() => setRecordingMode('composite')}
                                disabled={recordingState !== 'idle'}
                                className={`p-3 text-xs rounded-xl border text-left flex flex-col gap-1.5 transition-all cursor-pointer ${
                                  recordingMode === 'composite' 
                                    ? 'bg-amber-500/10 border-amber-500 text-amber-400' 
                                    : 'border-[#252a3d] hover:border-[#383f5d] bg-[#171a25]/40 text-gray-300'
                                } disabled:opacity-50 disabled:cursor-not-allowed`}
                              >
                                <span className="font-bold flex items-center gap-1.5">
                                  <Layers size={13} /> Composite Output
                                </span>
                                <span className="text-[10px] text-gray-400 leading-normal">
                                  Records camera stream AND translucent overlay template. Shows exactly what is on your screen.
                                </span>
                              </button>

                              <button
                                id="rec-mode-camera"
                                onClick={() => setRecordingMode('camera')}
                                disabled={recordingState !== 'idle'}
                                className={`p-3 text-xs rounded-xl border text-left flex flex-col gap-1.5 transition-all cursor-pointer ${
                                  recordingMode === 'camera' 
                                    ? 'bg-amber-500/10 border-amber-500 text-amber-400' 
                                    : 'border-[#252a3d] hover:border-[#383f5d] bg-[#171a25]/40 text-gray-300'
                                } disabled:opacity-50 disabled:cursor-not-allowed`}
                              >
                                <span className="font-bold flex items-center gap-1.5">
                                  <Camera size={13} /> Camera Only
                                </span>
                                <span className="text-[10px] text-gray-400 leading-normal">
                                  Records raw camera feed ONLY. Yields a clean recording of your drawing without the stencil overlay.
                                </span>
                              </button>
                            </div>
                          </div>

                          {/* Sound settings */}
                          <div className="flex items-center justify-between p-3.5 bg-[#171a25]/50 border border-[#252a3d] rounded-xl">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                                {isMicMuted ? <MicOff size={13} className="text-gray-400" /> : <Mic size={13} className="text-amber-500" />}
                                Record Microphone
                              </span>
                              <span className="text-[10px] text-gray-400">
                                Capture natural sound like drawing scratching or voice explanation
                              </span>
                            </div>
                            
                            <button
                              id="toggle-mic-btn"
                              disabled={recordingState !== 'idle'}
                              onClick={() => setIsMicMuted(!isMicMuted)}
                              className={`w-11 h-6 rounded-full flex items-center p-1 transition-colors cursor-pointer ${
                                !isMicMuted ? 'bg-amber-500' : 'bg-gray-700'
                              } disabled:opacity-50`}
                            >
                              <div className={`w-4 h-4 bg-white rounded-full shadow-md transform duration-300 ${
                                !isMicMuted ? 'translate-x-5' : 'translate-x-0'
                              }`} />
                            </button>
                          </div>

                          {/* Primary Start/Stop Buttons */}
                          <div className="pt-2">
                            {recordingState === 'idle' ? (
                              <button
                                id="start-recording-btn"
                                onClick={startRecording}
                                className="w-full py-4 bg-red-600 hover:bg-red-500 text-white font-display text-sm font-bold rounded-xl flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer tracking-wider uppercase border border-red-500"
                              >
                                <Play size={16} fill="white" />
                                Start Session Recording
                              </button>
                            ) : (
                              <button
                                id="stop-recording-btn"
                                onClick={stopRecording}
                                className="w-full py-4 bg-slate-100 hover:bg-white text-slate-950 font-display text-sm font-bold rounded-xl flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer tracking-wider uppercase animate-pulse border border-white"
                              >
                                <Square size={14} fill="black" />
                                Stop Recording ({formatTime(recordingDuration)})
                              </button>
                            )}
                          </div>

                          {/* Render Recorded Output View */}
                          {recordedVideoUrl && (
                            <div id="recorded-video-container" className="pt-4 border-t border-[#1e2230] space-y-3">
                              <span className="text-xs font-mono font-medium text-amber-500 uppercase tracking-widest block">
                                Latest Recorded Session
                              </span>
                              
                              <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-[#2b3045] aspect-video flex items-center justify-center">
                                <video 
                                  id="recorded-playback"
                                  src={recordedVideoUrl} 
                                  controls 
                                  className="w-full h-full object-contain"
                                />
                              </div>

                              <div className="flex gap-2">
                                <a
                                  id="download-recording-link"
                                  href={recordedVideoUrl}
                                  download={`drawing-trace-${Date.now()}.webm`}
                                  className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-display text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                                >
                                  <Download size={14} />
                                  Download WebM Video
                                </a>
                                <button
                                  id="clear-recorded-video-btn"
                                  onClick={() => {
                                    setRecordedChunks([]);
                                    setRecordedVideoUrl(null);
                                  }}
                                  className="px-4 py-3 bg-[#171a25]/60 hover:bg-[#1f2334] border border-[#2c324c] text-gray-300 hover:text-white font-display text-xs font-bold rounded-xl transition-all cursor-pointer"
                                >
                                  Discard
                                </button>
                              </div>
                            </div>
                          )}

                        </div>
                      </>
                    )}
                  </motion.div>
                )}

                {/* 4. HELP & ARTIST TIPS */}
                {activeTab === 'help' && (
                  <motion.div
                    key="help-tab"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className="space-y-5 text-left text-sm text-gray-300 leading-relaxed"
                  >
                    <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl">
                      <h4 className="font-display font-bold text-amber-400 mb-1.5 text-xs uppercase tracking-wide">
                        What is Mobile Tracing?
                      </h4>
                      <p className="text-xs text-gray-300">
                        This utility lets you overlay transparent images on top of your camera feed. By propping up your smartphone over an actual piece of drawing paper, you can match drawing lines perfectly!
                      </p>
                    </div>

                    <div className="space-y-4">
                      <h4 className="font-mono text-[10px] text-amber-500 uppercase tracking-widest font-semibold">
                        Tracing Instructions:
                      </h4>

                      <div className="space-y-3.5 text-xs text-gray-400">
                        <div className="flex gap-2.5">
                          <span className="w-5 h-5 rounded-full bg-[#1e2230] text-amber-500 flex items-center justify-center font-mono font-bold flex-shrink-0">
                            1
                          </span>
                          <p>
                            <strong className="text-white">Prop up your phone:</strong> Set up a box, glass cup, or physical phone stand 6 to 10 inches directly above your blank tracing paper.
                          </p>
                        </div>

                        <div className="flex gap-2.5">
                          <span className="w-5 h-5 rounded-full bg-[#1e2230] text-amber-500 flex items-center justify-center font-mono font-bold flex-shrink-0">
                            2
                          </span>
                          <p>
                            <strong className="text-white">Select a template:</strong> Upload any reference picture or tap one of our preloaded stencil designs.
                          </p>
                        </div>

                        <div className="flex gap-2.5">
                          <span className="w-5 h-5 rounded-full bg-[#1e2230] text-amber-500 flex items-center justify-center font-mono font-bold flex-shrink-0">
                            3
                          </span>
                          <p>
                            <strong className="text-white">Calibrate and lock:</strong> Drag, pinch-to-zoom, or use nudge buttons until aligned. Hit <span className="text-amber-500 font-semibold font-mono">LOCK</span> so it doesn't move.
                          </p>
                        </div>

                        <div className="flex gap-2.5">
                          <span className="w-5 h-5 rounded-full bg-[#1e2230] text-amber-500 flex items-center justify-center font-mono font-bold flex-shrink-0">
                            4
                          </span>
                          <p>
                            <strong className="text-white">Record & trace:</strong> Start the recorder, pick up your pencil/pen, and trace while watching the screen projection!
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#1e2230] space-y-2">
                      <h4 className="font-display font-bold text-white text-xs">
                        💡 Expert Artists Tip:
                      </h4>
                      <p className="text-[11px] text-gray-400 italic">
                        Use "Trace Guide (Difference)" blend mode. It mathematically compares the reference stencil image with your pen strokes, lighting up glowing margins the instant your strokes perfectly match the lines!
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

            </div>

            {/* Camera Switch footer (Visible in panels) */}
            {cameras.length > 1 && (
              <div id="camera-selector-footer" className="p-4 bg-[#151821] border-t border-[#1e2230] flex items-center justify-between text-xs gap-3 flex-shrink-0">
                <span className="text-gray-400 font-medium whitespace-nowrap">Switch Camera:</span>
                <select
                  id="camera-device-select"
                  value={activeCameraId}
                  onChange={(e) => setActiveCameraId(e.target.value)}
                  className="bg-[#1e2230] border border-[#2b3045] rounded-lg px-2.5 py-1.5 text-xs text-white max-w-[200px] truncate outline-none cursor-pointer hover:border-amber-500/50 transition-colors"
                >
                  {cameras.map((cam) => (
                    <option key={cam.deviceId} value={cam.deviceId}>
                      {cam.label || `Camera ${cameras.indexOf(cam) + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

          </div>
        )}
      </div>

    </div>
  );
}
