// Camera utility functions for better device management

export interface CameraInfo {
  deviceId: string;
  label: string;
  kind: MediaDeviceInfo['kind'];
  groupId?: string;
}

export async function getAvailableCameras(): Promise<CameraInfo[]> {
  try {
    console.log('Requesting camera permission...');
    
    // Check if MediaDevices API is available
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access not available. This may be because the page is not served over HTTPS. Try accessing via localhost instead.');
    }
    
    // Request permission first
    const stream = await navigator.mediaDevices.getUserMedia({ 
      video: { 
        width: { ideal: 1280 },
        height: { ideal: 720 }
      } 
    });
    
    console.log('Permission granted, getting devices...');
    
    // Get all devices
    const devices = await navigator.mediaDevices.enumerateDevices();
    console.log('All devices:', devices);
    
    const videoDevices = devices.filter(device => device.kind === 'videoinput');
    console.log('Video devices found:', videoDevices);
    
    // Stop the permission stream
    stream.getTracks().forEach(track => track.stop());
    
    if (videoDevices.length === 0) {
      throw new Error('No video input devices found. Please check if your camera is connected and not being used by another application.');
    }
    
    return videoDevices.map(device => ({
      deviceId: device.deviceId,
      label: device.label || `Camera ${device.deviceId.slice(0, 8)}`,
      kind: device.kind,
      groupId: device.groupId
    }));
  } catch (error) {
    console.error('Error getting cameras:', error);
    if (error instanceof Error) {
      if (error.name === 'NotAllowedError') {
        throw new Error('Camera permission denied. Please allow camera access and refresh the page.');
      } else if (error.name === 'NotFoundError') {
        throw new Error('No cameras found. Please check if your camera is connected.');
      } else if (error.name === 'NotReadableError') {
        throw new Error('Camera is being used by another application. Please close other camera apps and refresh.');
      }
    }
    throw new Error('Could not access cameras. Please check permissions and try refreshing the page.');
  }
}

export function findPreferredCamera(cameras: CameraInfo[]): CameraInfo | null {
  // Look for OBS Virtual Camera first
  const obsCamera = cameras.find(camera => 
    camera.label.toLowerCase().includes('obs') || 
    camera.label.toLowerCase().includes('virtual') ||
    camera.label.toLowerCase().includes('camlink') ||
    camera.label.toLowerCase().includes('elgato')
  );
  
  if (obsCamera) return obsCamera;
  
  // Look for other common virtual camera names
  const virtualCamera = cameras.find(camera => 
    camera.label.toLowerCase().includes('virtual') ||
    camera.label.toLowerCase().includes('screen') ||
    camera.label.toLowerCase().includes('capture')
  );
  
  if (virtualCamera) return virtualCamera;
  
  // Return first available camera (prioritize built-in webcams)
  if (cameras.length === 0) return null;
  
  // Look for built-in webcams first
  const builtInCamera = cameras.find(camera => 
    camera.label.toLowerCase().includes('built-in') ||
    camera.label.toLowerCase().includes('integrated') ||
    camera.label.toLowerCase().includes('webcam') ||
    camera.label.toLowerCase().includes('facetime') ||
    camera.label.toLowerCase().includes('camera')
  );
  
  return builtInCamera || cameras[0];
}

export async function testCameraStream(deviceId: string): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        deviceId: { exact: deviceId },
        width: { ideal: 640 },
        height: { ideal: 480 }
      }
    });
    
    // Clean up the test stream
    stream.getTracks().forEach(track => track.stop());
    return true;
  } catch (error) {
    console.error('Camera test failed:', error);
    return false;
  }
}

export function getCameraDisplayName(camera: CameraInfo): string {
  // Clean up common camera names for better display
  let displayName = camera.label;
  
  if (displayName.includes('OBS')) {
    return '🎥 OBS Virtual Camera';
  } else if (displayName.includes('CamLink')) {
    return '📷 Elgato CamLink';
  } else if (displayName.includes('Virtual')) {
    return '🖥️ Virtual Camera';
  } else if (displayName.includes('USB')) {
    return '📹 USB Camera';
  } else if (displayName.includes('HD')) {
    return '📹 HD Camera';
  }
  
  return `📷 ${displayName}`;
}
