'use client';
import { useEffect, useRef, useState } from 'react';
import { Camera } from '@mediapipe/camera_utils';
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

export function useFaceMesh(videoElement: HTMLVideoElement | null) {
  const [result, setResult] = useState<FaceMeshResult>({
    landmarks: [],
    pose: null,
    faceDetected: false,
    confidence: 0
  });
  
  const faceMeshRef = useRef<FaceMesh | null>(null);
  const cameraRef = useRef<Camera | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string>('');
  const [initializationStep, setInitializationStep] = useState<string>('Starting...');

  useEffect(() => {
    if (!videoElement || isInitialized) return;

    const initializeFaceMesh = async () => {
      try {
        setInitializationStep('Loading MediaPipe...');
        setError('');
        
        // Check if MediaPipe classes are available
        if (typeof FaceMesh === 'undefined' || typeof Camera === 'undefined') {
          throw new Error('MediaPipe classes not loaded. Check CDN connection.');
        }

        setInitializationStep('Initializing FaceMesh...');
        
        // Initialize FaceMesh
        const faceMesh = new FaceMesh({
          locateFile: (file) => {
            console.log('Loading MediaPipe file:', file);
            // Use local files from public directory
            return `/mediapipe/${file}`;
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
          if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
            const landmarks = results.multiFaceLandmarks[0];
            const pose = calculateFacePose(landmarks);
            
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
            setResult({
              landmarks: [],
              pose: null,
              faceDetected: false,
              confidence: 0
            });
          }
        });

        setInitializationStep('Initializing camera...');
        
        // Initialize camera
        const camera = new Camera(videoElement, {
          onFrame: async () => {
            if (faceMeshRef.current) {
              await faceMeshRef.current.send({ image: videoElement });
            }
          },
          width: 1280,
          height: 720
        });

        setInitializationStep('Starting camera...');
        
        await camera.start();
        
        faceMeshRef.current = faceMesh;
        cameraRef.current = camera;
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
      if (cameraRef.current) {
        cameraRef.current.stop();
      }
      if (faceMeshRef.current) {
        faceMeshRef.current.close();
      }
    };
  }, [videoElement, isInitialized]);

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

// Utility function to get specific facial regions
export function getFacialRegions(landmarks: FaceLandmarks[]) {
  if (landmarks.length === 0) return null;

  // Define landmark indices for different facial regions
  const regions = {
    // Eye regions
    leftEye: landmarks.slice(33, 42), // Left eye landmarks
    rightEye: landmarks.slice(362, 371), // Right eye landmarks
    
    // Under-eye regions
    leftUnderEye: landmarks.slice(243, 250), // Left under-eye
    rightUnderEye: landmarks.slice(463, 470), // Right under-eye
    
    // Cheek regions
    leftCheek: landmarks.slice(116, 125), // Left cheek
    rightCheek: landmarks.slice(345, 354), // Right cheek
    
    // Forehead
    forehead: landmarks.slice(9, 20), // Forehead region
    
    // Jawline
    jawline: landmarks.slice(172, 180), // Jawline landmarks
    
    // Nose
    nose: landmarks.slice(1, 10), // Nose region
  };

  return regions;
}

// Calculate skin metrics from facial regions
export function calculateSkinMetrics(regions: ReturnType<typeof getFacialRegions>, videoElement: HTMLVideoElement) {
  if (!regions || !videoElement) return null;

  // This would be implemented with actual image analysis
  // For now, return placeholder values based on landmark positions
  const metrics = {
    underEyeDarkness: 0.5, // Placeholder
    cheekSmoothness: 0.7, // Placeholder
    foreheadEvenness: 0.6, // Placeholder
    jawlineDefinition: 0.8, // Placeholder
  };

  return metrics;
}
