'use client';
import React from 'react';
import { gatesFrom, computeMetricsStub } from '@/utils/metrics';
import { useFaceMesh } from '@/hooks/useFaceMesh';
import { useFaceMeshSimple } from '@/hooks/useFaceMeshSimple';
import { useFaceMeshDirect } from '@/hooks/useFaceMeshDirect';
import { getAvailableCameras, findPreferredCamera, getCameraDisplayName } from '@/utils/cameraUtils';

export function CameraView(props: { onSnap:(blob:Blob, metrics:ReturnType<typeof computeMetricsStub>)=>void }){
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [g, setG] = React.useState(() => ({ ok:false, reason:'no_face', brightness:0, colorCast:0, sharpness:0, yaw:0, pitch:0 } as any));
  const [ready, setReady] = React.useState(false);
  const [countdown, setCountdown] = React.useState(0);
  const [showOverlay, setShowOverlay] = React.useState(true);
  const [showFaceMesh, setShowFaceMesh] = React.useState(true);
  const [availableCameras, setAvailableCameras] = React.useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = React.useState<string>('');
  const [cameraError, setCameraError] = React.useState<string>('');
  const [disableFaceMesh, setDisableFaceMesh] = React.useState(false);
  const [poseCalibration, setPoseCalibration] = React.useState<{yaw: number, pitch: number} | null>(null);
  const [lastLandmarkUpdate, setLastLandmarkUpdate] = React.useState<number>(0);
  const [coordinateTransform, setCoordinateTransform] = React.useState<{flipX: boolean, flipY: boolean}>({flipX: false, flipY: false});

  // Try multiple FaceMesh approaches with fallbacks
  const simpleFaceMesh = useFaceMeshSimple(videoRef.current);
  const complexFaceMesh = useFaceMesh(videoRef.current);
  const directFaceMesh = useFaceMeshDirect(videoRef.current);
  
  // Choose the best available option
  let faceMeshResult;
  if (disableFaceMesh) {
    faceMeshResult = {
      landmarks: [],
      pose: null,
      faceDetected: false,
      confidence: 0,
      isInitialized: false,
      error: 'FaceMesh disabled',
      initializationStep: 'Disabled'
    };
  } else if (simpleFaceMesh.isInitialized && !simpleFaceMesh.error) {
    faceMeshResult = simpleFaceMesh;
  } else if (complexFaceMesh.isInitialized && !complexFaceMesh.error) {
    faceMeshResult = complexFaceMesh;
  } else if (directFaceMesh.isInitialized) {
    faceMeshResult = directFaceMesh;
  } else {
    // Use the one with the least error or most progress
    const options = [simpleFaceMesh, complexFaceMesh, directFaceMesh];
    faceMeshResult = options.reduce((best, current) => {
      if (current.isInitialized) return current;
      if (best.error && !current.error) return current;
      return best;
    });
  }
  
  const { landmarks, pose, faceDetected, confidence, isInitialized, error, initializationStep } = faceMeshResult;

  // Track landmark updates
  React.useEffect(() => {
    if (landmarks.length > 0) {
      setLastLandmarkUpdate(Date.now());
    }
  }, [landmarks]);

  // Load cameras function
  const loadCameras = React.useCallback(async () => {
    try {
      setCameraError(''); // Clear any previous errors
      const cameras = await getAvailableCameras();
      setAvailableCameras(cameras);
      
      // Auto-select preferred camera (OBS, CamLink, etc.)
      const preferredCamera = findPreferredCamera(cameras);
      if (preferredCamera) {
        setSelectedCameraId(preferredCamera.deviceId);
      }
    } catch (error) {
      console.error('Error loading cameras:', error);
      if (error instanceof Error) {
        setCameraError(error.message);
      } else {
        setCameraError('Could not access cameras. Please check permissions.');
      }
    }
  }, []);

  // Manual permission request function
  const requestCameraPermission = React.useCallback(async () => {
    try {
      setCameraError('');
      console.log('Requesting camera permission manually...');
      
      // Check if MediaDevices API is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access not available. This may be because the page is not served over HTTPS. Try accessing via localhost instead.');
      }
      
      // Request permission explicitly
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 }
        } 
      });
      
      console.log('Permission granted, stopping test stream...');
      // Stop the test stream
      stream.getTracks().forEach(track => track.stop());
      
      // Now try to load cameras
      await loadCameras();
    } catch (error) {
      console.error('Permission request failed:', error);
      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          setCameraError('Camera permission denied. Please allow camera access in your browser settings and refresh the page.');
        } else if (error.name === 'NotFoundError') {
          setCameraError('No cameras found. Please check if your camera is connected and not being used by another application.');
        } else if (error.name === 'NotReadableError') {
          setCameraError('Camera is being used by another application. Please close other camera apps and try again.');
        } else {
          setCameraError(`Camera access failed: ${error.message}`);
        }
      } else {
        setCameraError('Could not access cameras. Please check browser permissions.');
      }
    }
  }, [loadCameras]);

  // Get available cameras on component mount
  React.useEffect(() => {
    loadCameras();
  }, [loadCameras]);

  // Start camera when a camera is selected
  React.useEffect(() => {
    if (!selectedCameraId) return;
    
    let stream: MediaStream | null = null;
    setCameraError('');
    
    const startCamera = async () => {
      try {
        const constraints = {
          video: {
            deviceId: { exact: selectedCameraId },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        };
        
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setReady(true);
        }
      } catch (error) {
        console.error('Error starting camera:', error);
        setCameraError('Failed to start camera. Please try selecting a different camera.');
        setReady(false);
      }
    };
    
    startCamera();
    
    return () => { 
      stream?.getTracks().forEach(t => t.stop()); 
      setReady(false);
    };
  }, [selectedCameraId]);

  React.useEffect(() => {
    if (!ready || !videoRef.current) return;
    const id = setInterval(() => {
      // Use real FaceMesh pose data or fallback to zero
      let currentPose = pose ? { yaw: pose.yaw, pitch: pose.pitch } : { yaw: 0, pitch: 0 };
      
      // Apply pose calibration if available
      if (poseCalibration && pose) {
        currentPose = {
          yaw: pose.yaw - poseCalibration.yaw,
          pitch: pose.pitch - poseCalibration.pitch
        };
      }
      
      setG(gatesFrom(videoRef.current!, currentPose));
    }, 250);
    return () => clearInterval(id);
  }, [ready, pose, poseCalibration]);

  const getErrorMessage = (reason: string) => {
    switch (reason) {
      case 'brightness': return g.brightness < 65 ? 'Too dark. Step near a window or turn on front light.' : 'Too bright. Move away from direct light.';
      case 'color': return 'Lighting color is skewed. Move away from colored lights.';
      case 'sharpness': return 'Image is blurry. Hold still for 1s.';
      case 'pose': return 'Face not centered. Match the outline.';
      case 'no_face': return faceDetected ? 'FaceMesh detected but pose needs adjustment.' : 'No face detected. Position your face in the center.';
      default: return 'Not ready for capture.';
    }
  };

  const startCountdown = () => {
    setCountdown(3);
    const interval = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          // Haptic feedback (if supported)
          if (navigator.vibrate) navigator.vibrate(100);
          captureImage();
          return 0;
        }
        // Haptic tick for countdown
        if (navigator.vibrate) navigator.vibrate(50);
        return prev - 1;
      });
    }, 1000);
  };

  const captureImage = async () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(videoRef.current, 0, 0);
    const blob = await new Promise<Blob>(res => canvas.toBlob(b => res(b!), 'image/jpeg', 0.9));
    
    // Pass face landmarks to metrics calculation for enhanced analysis
    const metrics = computeMetricsStub(g, landmarks);
    props.onSnap(blob, metrics);
  };

  const handleCapture = () => {
    if (!g.ok) return;
    startCountdown();
  };

  return (
    <div className="space-y-3">
      <div className="text-sm bg-yellow-900/40 text-yellow-200 px-3 py-2 rounded">
        Front-facing light, neutral color, steady phone. We block bad lighting to keep your progress honest.
      </div>

      {/* Camera Selection */}
      <div className="bg-white/5 rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <label className="block text-sm font-medium text-white">
            Select Camera:
          </label>
          <button
            onClick={async () => {
              try {
                const cameras = await getAvailableCameras();
                setAvailableCameras(cameras);
                
                // Auto-select preferred camera after refresh
                const preferredCamera = findPreferredCamera(cameras);
                if (preferredCamera) {
                  setSelectedCameraId(preferredCamera.deviceId);
                }
              } catch (error) {
                console.error('Error refreshing cameras:', error);
                setCameraError('Failed to refresh cameras');
              }
            }}
            className="px-2 py-1 text-xs bg-white/10 hover:bg-white/20 rounded text-white"
          >
            🔄 Refresh
          </button>
        </div>
        
        {availableCameras.length > 0 ? (
          <select
            value={selectedCameraId}
            onChange={(e) => setSelectedCameraId(e.target.value)}
            className="w-full p-2 bg-black/50 border border-white/20 rounded text-white"
          >
            {availableCameras.map((camera) => (
              <option key={camera.deviceId} value={camera.deviceId}>
                {getCameraDisplayName(camera)}
              </option>
            ))}
          </select>
        ) : (
          <div className="text-sm text-neutral-400 p-2">
            No cameras detected. Make sure OBS Virtual Camera is running or your camera is connected.
          </div>
        )}
        
        {cameraError && (
          <div className="mt-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
            <div className="text-red-300 text-sm font-medium mb-2">
              Camera Error
            </div>
            <div className="text-red-400 text-xs mb-3">
              {cameraError}
            </div>
            <div className="flex gap-2">
              <button
                onClick={loadCameras}
                className="px-3 py-1 text-xs bg-blue-500/20 hover:bg-blue-500/30 rounded text-blue-300"
              >
                🔄 Refresh
              </button>
              <button
                onClick={requestCameraPermission}
                className="px-3 py-1 text-xs bg-green-500/20 hover:bg-green-500/30 rounded text-green-300"
              >
                📷 Request Permission
              </button>
            </div>
          </div>
        )}
        
        {availableCameras.length === 0 && !cameraError && (
          <div className="mt-2 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
            <div className="text-yellow-300 text-sm font-medium mb-2">
              No Cameras Detected
            </div>
            <div className="text-xs text-yellow-400 space-y-1 mb-3">
              <div>• <strong>Built-in webcam:</strong> Make sure no other apps are using the camera</div>
              <div>• <strong>Browser permissions:</strong> Allow camera access when prompted</div>
              <div>• <strong>OBS Virtual Camera:</strong> Make sure OBS is running and "Start Virtual Camera" is active</div>
              <div>• <strong>External cameras:</strong> Check USB connections and drivers</div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={loadCameras}
                className="px-3 py-1 text-xs bg-blue-500/20 hover:bg-blue-500/30 rounded text-blue-300"
              >
                🔄 Refresh Cameras
              </button>
              <button
                onClick={requestCameraPermission}
                className="px-3 py-1 text-xs bg-green-500/20 hover:bg-green-500/30 rounded text-green-300"
              >
                📷 Grant Permission
              </button>
            </div>
          </div>
        )}
        
        {/* Debug Info */}
        {availableCameras.length > 0 && (
          <div className="mt-2 text-xs text-neutral-600">
            <details>
              <summary className="cursor-pointer">Debug Info</summary>
              <div className="mt-1 space-y-1">
                <div>Cameras detected: {availableCameras.length}</div>
                <div>Selected: {selectedCameraId}</div>
                <div>Ready: {ready ? 'Yes' : 'No'}</div>
                <div>FaceMesh: {isInitialized ? 'Initialized' : initializationStep}</div>
                <div>FaceMesh Error: {error || 'None'}</div>
                <div>Landmarks: {landmarks.length}</div>
                <div>Face Detected: {faceDetected ? 'Yes' : 'No'}</div>
                <div>Simple: {simpleFaceMesh.isInitialized ? 'Ready' : simpleFaceMesh.initializationStep}</div>
                <div>Complex: {complexFaceMesh.isInitialized ? 'Ready' : complexFaceMesh.initializationStep}</div>
                <div>Direct: {directFaceMesh.isInitialized ? 'Ready' : directFaceMesh.initializationStep}</div>
              </div>
            </details>
          </div>
        )}
      </div>
      
      <div className="relative w-full max-w-2xl mx-auto">
        <video ref={videoRef} playsInline muted className="w-full rounded bg-black aspect-video" />
        
        {/* No Camera Selected Overlay */}
        {!selectedCameraId && (
          <div className="absolute inset-0 bg-black/80 flex items-center justify-center rounded">
            <div className="text-center text-white">
              <div className="text-lg font-medium mb-2">No Camera Selected</div>
              <div className="text-sm text-neutral-400">
                Please select a camera from the dropdown above
              </div>
            </div>
          </div>
        )}
        
        {/* Framing Overlay */}
        {showOverlay && (
          <div className="absolute inset-0 pointer-events-none">
            {/* Ghost silhouette outline */}
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-48 h-64 border-2 border-white/30 rounded-full opacity-50">
              {/* Eye line */}
              <div className="absolute top-1/3 left-1/2 transform -translate-x-1/2 w-32 h-0.5 bg-white/30"></div>
              {/* Chin line */}
              <div className="absolute bottom-1/4 left-1/2 transform -translate-x-1/2 w-24 h-0.5 bg-white/30"></div>
            </div>
            
            {/* Test coordinate system with multiple fixed points */}
            {videoRef.current && (
              <>
                {/* Center point */}
                <div 
                  className="absolute w-4 h-4 bg-red-500 rounded-full border-2 border-white"
                  style={{
                    left: `${videoRef.current.clientWidth * 0.5 - 8}px`,
                    top: `${videoRef.current.clientHeight * 0.5 - 8}px`,
                    pointerEvents: 'none'
                  }}
                ></div>
                {/* Top-left corner */}
                <div 
                  className="absolute w-3 h-3 bg-blue-500 rounded-full border-2 border-white"
                  style={{
                    left: `${videoRef.current.clientWidth * 0.1 - 6}px`,
                    top: `${videoRef.current.clientHeight * 0.1 - 6}px`,
                    pointerEvents: 'none'
                  }}
                ></div>
                {/* Bottom-right corner */}
                <div 
                  className="absolute w-3 h-3 bg-green-500 rounded-full border-2 border-white"
                  style={{
                    left: `${videoRef.current.clientWidth * 0.9 - 6}px`,
                    top: `${videoRef.current.clientHeight * 0.9 - 6}px`,
                    pointerEvents: 'none'
                  }}
                ></div>
              </>
            )}

            {/* Face Mesh Overlay - MediaPipe style with SVG */}
            {showFaceMesh && landmarks.length > 0 && videoRef.current && (
              <svg 
                className="absolute pointer-events-none"
                style={{ 
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: `${videoRef.current.clientWidth}px`,
                  height: `${videoRef.current.clientHeight}px`
                }}
                viewBox={`0 0 ${videoRef.current.clientWidth} ${videoRef.current.clientHeight}`}
              >
                {/* Draw all 468 landmarks as red dots (like in the MediaPipe demo) */}
                {landmarks.map((landmark, index) => {
                  // Try different coordinate transformations to see if any work
                  let x = landmark.x * videoRef.current!.clientWidth;
                  let y = landmark.y * videoRef.current!.clientHeight;
                  
                  // Apply coordinate transformations based on state
                  if (coordinateTransform.flipY) {
                    y = videoRef.current!.clientHeight - y;
                  }
                  
                  if (coordinateTransform.flipX) {
                    x = videoRef.current!.clientWidth - x;
                  }
                  
                  // Debug: Log first few landmarks
                  if (index < 5) {
                    console.log(`Landmark ${index}: x=${landmark.x}, y=${landmark.y}, display x=${x}, y=${y}`);
                  }
                  
                  return (
                    <circle
                      key={index}
                      cx={x}
                      cy={y}
                      r="2"
                      fill="#ff0000"
                      opacity="0.8"
                    />
                  );
                })}
                
                {/* Draw face contour lines (green like MediaPipe demo) */}
                {landmarks.length >= 468 && (
                  <>
                    {/* Face contour outline */}
                    <path
                      d={`M ${landmarks[0].x * videoRef.current!.clientWidth} ${landmarks[0].y * videoRef.current!.clientHeight} ${landmarks.slice(1, 17).map(l => `L ${l.x * videoRef.current!.clientWidth} ${l.y * videoRef.current!.clientHeight}`).join(' ')} Z`}
                      stroke="#00ff00"
                      strokeWidth="1"
                      fill="none"
                      opacity="0.8"
                    />
                    
                    {/* Left eye contour */}
                    <path
                      d={`M ${landmarks[33].x * videoRef.current!.clientWidth} ${landmarks[33].y * videoRef.current!.clientHeight} ${landmarks.slice(33, 42).map(l => `L ${l.x * videoRef.current!.clientWidth} ${l.y * videoRef.current!.clientHeight}`).join(' ')} Z`}
                      stroke="#00ff00"
                      strokeWidth="1"
                      fill="none"
                      opacity="0.8"
                    />
                    
                    {/* Right eye contour */}
                    <path
                      d={`M ${landmarks[362].x * videoRef.current!.clientWidth} ${landmarks[362].y * videoRef.current!.clientHeight} ${landmarks.slice(362, 371).map(l => `L ${l.x * videoRef.current!.clientWidth} ${l.y * videoRef.current!.clientHeight}`).join(' ')} Z`}
                      stroke="#00ff00"
                      strokeWidth="1"
                      fill="none"
                      opacity="0.8"
                    />
                    
                    {/* Left eyebrow */}
                    <path
                      d={`M ${landmarks[70].x * videoRef.current!.clientWidth} ${landmarks[70].y * videoRef.current!.clientHeight} ${landmarks.slice(70, 84).map(l => `L ${l.x * videoRef.current!.clientWidth} ${l.y * videoRef.current!.clientHeight}`).join(' ')}`}
                      stroke="#00ff00"
                      strokeWidth="1"
                      fill="none"
                      opacity="0.8"
                    />
                    
                    {/* Right eyebrow */}
                    <path
                      d={`M ${landmarks[300].x * videoRef.current!.clientWidth} ${landmarks[300].y * videoRef.current!.clientHeight} ${landmarks.slice(300, 314).map(l => `L ${l.x * videoRef.current!.clientWidth} ${l.y * videoRef.current!.clientHeight}`).join(' ')}`}
                      stroke="#00ff00"
                      strokeWidth="1"
                      fill="none"
                      opacity="0.8"
                    />
                    
                    {/* Mouth contour */}
                    <path
                      d={`M ${landmarks[61].x * videoRef.current!.clientWidth} ${landmarks[61].y * videoRef.current!.clientHeight} ${landmarks.slice(61, 68).map(l => `L ${l.x * videoRef.current!.clientWidth} ${l.y * videoRef.current!.clientHeight}`).join(' ')} Z`}
                      stroke="#00ff00"
                      strokeWidth="1"
                      fill="none"
                      opacity="0.8"
                    />
                    
                    {/* Nose contour */}
                    <path
                      d={`M ${landmarks[1].x * videoRef.current!.clientWidth} ${landmarks[1].y * videoRef.current!.clientHeight} ${landmarks.slice(1, 6).map(l => `L ${l.x * videoRef.current!.clientWidth} ${l.y * videoRef.current!.clientHeight}`).join(' ')}`}
                      stroke="#00ff00"
                      strokeWidth="1"
                      fill="none"
                      opacity="0.8"
                    />
                  </>
                )}
                
                {/* Draw bounding box (red rectangle like MediaPipe demo) */}
                {landmarks.length >= 468 && (
                  (() => {
                    // Calculate bounding box from face contour
                    const contourPoints = landmarks.slice(0, 17);
                    const xs = contourPoints.map(p => p.x);
                    const ys = contourPoints.map(p => p.y);
                    const minX = Math.min(...xs) * videoRef.current!.clientWidth;
                    const maxX = Math.max(...xs) * videoRef.current!.clientWidth;
                    const minY = Math.min(...ys) * videoRef.current!.clientHeight;
                    const maxY = Math.max(...ys) * videoRef.current!.clientHeight;
                    const width = maxX - minX;
                    const height = maxY - minY;
                    
                    return (
                      <rect
                        x={minX}
                        y={minY}
                        width={width}
                        height={height}
                        stroke="#ff0000"
                        strokeWidth="2"
                        fill="none"
                        opacity="0.8"
                      />
                    );
                  })()
                )}
              </svg>
            )}
            
            {/* Pose Guidance Overlay */}
            {pose && faceDetected && !g.ok && g.reason === 'pose' && (
              <div className="absolute top-4 left-4 bg-red-500/80 text-white p-2 rounded text-sm">
                <div className="font-bold">Pose Adjustment Needed:</div>
                <div>Yaw: {pose.yaw.toFixed(1)}° (target: ±25°)</div>
                <div>Pitch: {pose.pitch.toFixed(1)}° (target: ±30°)</div>
                {Math.abs(pose.yaw) > 25 && (
                  <div className="text-yellow-200">
                    {pose.yaw > 0 ? 'Look more to the left' : 'Look more to the right'}
                  </div>
                )}
                {Math.abs(pose.pitch) > 30 && (
                  <div className="text-yellow-200">
                    {pose.pitch > 0 ? 'Look up more' : 'Look down more'}
                  </div>
                )}
              </div>
            )}
            
            {/* Countdown overlay */}
            {countdown > 0 && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                <div className="text-6xl font-bold text-white">{countdown}</div>
              </div>
            )}
          </div>
        )}
        
        {/* Toggle buttons */}
        <div className="absolute top-2 right-2 flex gap-2">
          <button 
            onClick={() => setShowFaceMesh(!showFaceMesh)}
            className="px-2 py-1 text-xs bg-black/50 text-white rounded"
          >
            {showFaceMesh ? 'Hide' : 'Show'} Mesh
          </button>
          <button 
            onClick={() => setShowOverlay(!showOverlay)}
            className="px-2 py-1 text-xs bg-black/50 text-white rounded"
          >
            {showOverlay ? 'Hide' : 'Show'} Guide
          </button>
        </div>
      </div>

      <div className="text-sm text-neutral-300">
        Bright: {g.brightness.toFixed(0)} · Cast: {g.colorCast.toFixed(2)} · Sharp: {g.sharpness.toFixed(0)} · Yaw: {g.yaw.toFixed(1)} · Pitch: {g.pitch.toFixed(1)}
      </div>
      
      {/* FaceMesh Status */}
      <div className="text-sm text-neutral-300">
        FaceMesh: {isInitialized ? (
          faceDetected ? `✅ Detected (${landmarks.length} pts)` : '❌ No face'
        ) : (
          <span className="text-yellow-400">🔄 {initializationStep}</span>
        )}
        {pose && ` · Pose: Y${pose.yaw.toFixed(1)}° P${pose.pitch.toFixed(1)}° R${pose.roll.toFixed(1)}°`}
        {faceDetected && landmarks.length > 0 && (
          <div className="text-xs text-blue-400">
            First landmark: ({landmarks[0]?.x.toFixed(3)}, {landmarks[0]?.y.toFixed(3)})
            {videoRef.current && (
              <span> → Display: ({Math.round(landmarks[0]?.x * videoRef.current.clientWidth)}, {Math.round(landmarks[0]?.y * videoRef.current.clientHeight)})</span>
            )}
            <br />
            <span className="text-yellow-400">
              Landmark count: {landmarks.length} | Face detected: {faceDetected ? 'Yes' : 'No'} | Confidence: {confidence.toFixed(2)}
            </span>
            <br />
            <span className="text-cyan-400">
              Last update: {lastLandmarkUpdate > 0 ? new Date(lastLandmarkUpdate).toLocaleTimeString() : 'Never'} | 
              Time since update: {lastLandmarkUpdate > 0 ? Math.round((Date.now() - lastLandmarkUpdate) / 1000) : 'N/A'}s ago
            </span>
          </div>
        )}
        {videoRef.current && (
          <div className="text-xs text-purple-400">
            Video: {videoRef.current.videoWidth}x{videoRef.current.videoHeight} | Display: {videoRef.current.clientWidth}x{videoRef.current.clientHeight}
            <br />
            <span className="text-orange-400">
              Camera: {selectedCameraId.includes('virtual') ? 'VIRTUAL CAMERA DETECTED' : 'Physical Camera'} | 
              Stream: {videoRef.current.srcObject ? 'Active' : 'Inactive'}
            </span>
          </div>
        )}
        {faceDetected && landmarks.length >= 468 && (
          <span className="text-green-400"> · Enhanced Analysis Active</span>
        )}
        {error && (
          <div className="mt-1 space-x-2">
            <span className="text-red-400">Error: {error}</span>
            <button
              onClick={() => window.location.reload()}
              className="px-2 py-1 text-xs bg-red-500/20 hover:bg-red-500/30 rounded text-red-300"
            >
              Retry
            </button>
            <button
              onClick={() => {
                console.log('Current landmarks:', landmarks.slice(0, 5));
                console.log('FaceMesh result:', faceMeshResult);
                console.log('Video element:', videoRef.current);
              }}
              className="px-2 py-1 text-xs bg-green-500/20 hover:bg-green-500/30 rounded text-green-300"
            >
              Debug Landmarks
            </button>
            <button
              onClick={() => setCoordinateTransform({flipX: !coordinateTransform.flipX, flipY: coordinateTransform.flipY})}
              className={`px-2 py-1 text-xs rounded ${coordinateTransform.flipX ? 'bg-orange-500/30 text-orange-300' : 'bg-gray-500/20 text-gray-300'}`}
            >
              Flip X
            </button>
            <button
              onClick={() => setCoordinateTransform({flipX: coordinateTransform.flipX, flipY: !coordinateTransform.flipY})}
              className={`px-2 py-1 text-xs rounded ${coordinateTransform.flipY ? 'bg-orange-500/30 text-orange-300' : 'bg-gray-500/20 text-gray-300'}`}
            >
              Flip Y
            </button>
            <button
              onClick={() => {
                console.log('=== VIRTUAL CAMERA DEBUG ===');
                console.log('Selected camera:', selectedCameraId);
                console.log('Video element:', videoRef.current);
                console.log('Video stream:', videoRef.current?.srcObject);
                console.log('Video dimensions:', {
                  videoWidth: videoRef.current?.videoWidth,
                  videoHeight: videoRef.current?.videoHeight,
                  clientWidth: videoRef.current?.clientWidth,
                  clientHeight: videoRef.current?.clientHeight
                });
                console.log('Available cameras:', availableCameras);
              }}
              className="px-2 py-1 text-xs bg-purple-500/20 hover:bg-purple-500/30 rounded text-purple-300"
            >
              Debug Camera
            </button>
            {!disableFaceMesh && (
              <button
                onClick={() => setDisableFaceMesh(true)}
                className="px-2 py-1 text-xs bg-yellow-500/20 hover:bg-yellow-500/30 rounded text-yellow-300"
              >
                Disable FaceMesh
              </button>
            )}
            <button
              onClick={() => {
                // Clear cache and reload
                if ('caches' in window) {
                  caches.keys().then(names => {
                    names.forEach(name => caches.delete(name));
                    window.location.reload();
                  });
                } else {
                  window.location.reload();
                }
              }}
              className="px-2 py-1 text-xs bg-blue-500/20 hover:bg-blue-500/30 rounded text-blue-300"
            >
              Clear Cache & Reload
            </button>
          </div>
        )}
        
        {disableFaceMesh && (
          <div className="mt-1">
            <span className="text-yellow-400">FaceMesh disabled - using basic pose detection</span>
            <button
              onClick={() => setDisableFaceMesh(false)}
              className="ml-2 px-2 py-1 text-xs bg-green-500/20 hover:bg-green-500/30 rounded text-green-300"
            >
              Re-enable
            </button>
          </div>
        )}
      </div>
      
      {/* Pose Calibration */}
      {pose && faceDetected && (
        <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3">
          <div className="text-sm text-blue-300 mb-2">
            <strong>Pose Calibration:</strong> Yaw: {pose.yaw.toFixed(1)}° | Pitch: {pose.pitch.toFixed(1)}° | Roll: {pose.roll.toFixed(1)}°
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setPoseCalibration({ yaw: pose.yaw, pitch: pose.pitch })}
              className="px-3 py-1 text-xs bg-blue-500/20 hover:bg-blue-500/30 rounded text-blue-300"
            >
              Calibrate Current Position
            </button>
            {poseCalibration && (
              <button
                onClick={() => setPoseCalibration(null)}
                className="px-3 py-1 text-xs bg-red-500/20 hover:bg-red-500/30 rounded text-red-300"
              >
                Reset Calibration
              </button>
            )}
          </div>
          {poseCalibration && (
            <div className="text-xs text-blue-400 mt-1">
              Calibrated: Yaw {poseCalibration.yaw.toFixed(1)}°, Pitch {poseCalibration.pitch.toFixed(1)}°
            </div>
          )}
        </div>
      )}

      <div className={`text-sm ${g.ok ? 'text-emerald-400' : 'text-red-300'}`}>
        {g.ok ? 'Good to capture' : getErrorMessage(g.reason)}
      </div>
      
      <button 
        onClick={handleCapture} 
        disabled={!g.ok || countdown > 0} 
        className="px-4 py-2 rounded bg-white/10 hover:bg-white/20 disabled:opacity-40"
      >
        {countdown > 0 ? `${countdown}...` : 'Capture'}
      </button>
    </div>
  );
}