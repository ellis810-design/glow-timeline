'use client';
import { useEffect, useRef, useState } from 'react';
import { FaceMesh } from '@mediapipe/face_mesh';

export interface FaceLandmarks {
  x: number;
  y: number;
  z: number;
}

export interface FacePose {
  yaw: number;
  pitch: number;
  roll: number;
}

export interface FaceMeshResult {
  landmarks: FaceLandmarks[];
  pose: FacePose | null;
  faceDetected: boolean;
  confidence: number;
}

export function useFaceMeshSimple(videoElement: HTMLVideoElement | null) {
  const [result, setResult] = useState<FaceMeshResult>({
    landmarks: [],
    pose: null,
    faceDetected: false,
    confidence: 0
  });
  
  const faceMeshRef = useRef<FaceMesh | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string>('');
  const [initializationStep, setInitializationStep] = useState<string>('Starting...');
  const animationFrameRef = useRef<number>();

  useEffect(() => {
    if (!videoElement || isInitialized) return;

    const initializeFaceMesh = async () => {
      try {
        setInitializationStep('Loading MediaPipe...');
        setError('');
        
        // Check if MediaPipe classes are available
        if (typeof FaceMesh === 'undefined') {
          throw new Error('MediaPipe FaceMesh not loaded. Check CDN connection.');
        }

        setInitializationStep('Initializing FaceMesh...');
        
        // Initialize FaceMesh with better error handling
        const faceMesh = new FaceMesh({
          locateFile: (file) => {
            console.log('Loading MediaPipe file:', file);
            // Try local files first, fallback to CDN
            const localPath = `/mediapipe/${file}`;
            const cdnPath = `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`;
            
            // For now, use local files - we can add fallback logic later
            return localPath;
          }
        });

        setInitializationStep('Setting FaceMesh options...');
        
        faceMesh.setOptions({
          maxNumFaces: 1,
          refineLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });

        setInitializationStep('Setting up results handler...');
        
        faceMesh.onResults((results) => {
          console.log('FaceMesh results:', results);
          if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
            const landmarks = results.multiFaceLandmarks[0];
            const pose = calculateFacePose(landmarks);
            
            // Log first few landmarks to debug
            console.log('First 5 landmarks:', landmarks.slice(0, 5));
            console.log('Face detection confidence:', results.multiFaceLandmarks.length);
            
            setResult({
              landmarks: landmarks.map(lm => ({
                x: lm.x,
                y: lm.y,
                z: lm.z
              })),
              pose,
              faceDetected: true,
              confidence: results.multiFaceLandmarks.length > 0 ? 0.9 : 0
            });
          } else {
            console.log('No face detected in frame');
            setResult({
              landmarks: [],
              pose: null,
              faceDetected: false,
              confidence: 0
            });
          }
        });

        setInitializationStep('Starting processing loop...');
        
        faceMeshRef.current = faceMesh;
        setIsInitialized(true);
        setInitializationStep('FaceMesh ready!');
        
        console.log('FaceMesh initialized successfully');
      } catch (error) {
        console.error('Error initializing FaceMesh:', error);
        setError(error instanceof Error ? error.message : 'Unknown error');
        setIsInitialized(false);
        setInitializationStep('Failed to initialize');
      }
    };

    initializeFaceMesh();

    return () => {
      if (faceMeshRef.current) {
        faceMeshRef.current.close();
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [videoElement, isInitialized]);

  // Process video frames manually
  useEffect(() => {
    if (!isInitialized || !videoElement || !faceMeshRef.current) return;

    const processFrame = async () => {
      if (videoElement.readyState >= 2 && faceMeshRef.current) {
        try {
          // Debug video element state (less frequent)
          if (Math.random() < 0.01) { // Only log 1% of frames
            console.log('Processing frame - Video dimensions:', {
              videoWidth: videoElement.videoWidth,
              videoHeight: videoElement.videoHeight,
              clientWidth: videoElement.clientWidth,
              clientHeight: videoElement.clientHeight,
              readyState: videoElement.readyState
            });
          }
          
          await faceMeshRef.current.send({ image: videoElement });
        } catch (error) {
          console.error('Error processing frame:', error);
        }
      }
      animationFrameRef.current = requestAnimationFrame(processFrame);
    };

    processFrame();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isInitialized, videoElement]);

  return {
    ...result,
    isInitialized,
    error,
    initializationStep
  };
}

// Calculate face pose from landmarks
function calculateFacePose(landmarks: any[]): FacePose {
  // Key landmark indices for pose calculation
  const NOSE_TIP = 1;
  const LEFT_EYE = 33;
  const RIGHT_EYE = 362;
  const LEFT_MOUTH = 61;
  const RIGHT_MOUTH = 291;
  const CHIN = 152;

  const nose = landmarks[NOSE_TIP];
  const leftEye = landmarks[LEFT_EYE];
  const rightEye = landmarks[RIGHT_EYE];
  const leftMouth = landmarks[LEFT_MOUTH];
  const rightMouth = landmarks[RIGHT_MOUTH];
  const chin = landmarks[CHIN];

  // Calculate yaw (left-right rotation)
  const eyeDistance = Math.abs(rightEye.x - leftEye.x);
  const noseOffset = (nose.x - (leftEye.x + rightEye.x) / 2) / eyeDistance;
  const yaw = Math.atan(noseOffset * 2) * (180 / Math.PI);

  // Calculate pitch (up-down rotation)
  const eyeLevel = (leftEye.y + rightEye.y) / 2;
  const mouthLevel = (leftMouth.y + rightMouth.y) / 2;
  const faceHeight = Math.abs(eyeLevel - mouthLevel);
  const noseOffsetY = (nose.y - eyeLevel) / faceHeight;
  const pitch = Math.atan(noseOffsetY * 2) * (180 / Math.PI);

  // Calculate roll (tilt rotation)
  const eyeAngle = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
  const roll = eyeAngle * (180 / Math.PI);

  return {
    yaw: Math.max(-90, Math.min(90, yaw)),
    pitch: Math.max(-90, Math.min(90, pitch)),
    roll: Math.max(-90, Math.min(90, roll))
  };
}
