import React, { useEffect, useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';

const AirCanvas = () => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const drawCanvasRef = useRef(null);
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [currentColor, setCurrentColor] = useState('#00ff00');
  const [status, setStatus] = useState('Click "Start Webcam" to begin');
  const handsRef = useRef(null);
  const lastPointRef = useRef(null);
  const isDrawingRef = useRef(false);
  const selectedColorRef = useRef('#00ff00');

  const colors = [
    { color: '#ff0000', name: 'Red' },
    { color: '#00ff00', name: 'Green' },
    { color: '#0000ff', name: 'Blue' },
    { color: '#ffff00', name: 'Yellow' },
    { color: '#ff00ff', name: 'Magenta' },
    { color: '#00ffff', name: 'Cyan' },
    { color: '#ffffff', name: 'White' }
  ];

  const colorButtonSize = 50;
  const colorButtonMargin = 10;

  useEffect(() => {
    selectedColorRef.current = currentColor;
  }, [currentColor]);

  useEffect(() => {
    const loadHandTracking = async () => {
      try {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js';
        script.async = true;
        document.head.appendChild(script);

        const cameraScript = document.createElement('script');
        cameraScript.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js';
        cameraScript.async = true;
        document.head.appendChild(cameraScript);

        const drawingScript = document.createElement('script');
        drawingScript.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils/drawing_utils.js';
        drawingScript.async = true;
        document.head.appendChild(drawingScript);

        await new Promise((resolve) => {
          script.onload = () => {
            cameraScript.onload = () => {
              drawingScript.onload = resolve;
            };
          };
        });
      } catch (error) {
        setStatus('Error loading hand tracking');
      }
    };

    loadHandTracking();
  }, []);

  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720 }
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsWebcamActive(true);
        setStatus('Webcam active - Point with index finger to draw!');
        
        videoRef.current.onloadedmetadata = () => {
          initializeHandTracking();
        };
      }
    } catch (error) {
      setStatus('Error accessing webcam. Please allow camera permissions.');
    }
  };

  const initializeHandTracking = () => {
    if (!window.Hands) {
      setTimeout(initializeHandTracking, 100);
      return;
    }

    const hands = new window.Hands({
      locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
      }
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.7,
      minTrackingConfidence: 0.7
    });

    hands.onResults(onHandResults);
    handsRef.current = hands;

    if (videoRef.current) {
      const camera = new window.Camera(videoRef.current, {
        onFrame: async () => {
          if (handsRef.current && videoRef.current) {
            await handsRef.current.send({ image: videoRef.current });
          }
        },
        width: 1280,
        height: 720
      });
      camera.start();
    }
  };

  const checkColorButtonClick = (x, y) => {
    colors.forEach((colorObj, index) => {
      const buttonX = colorButtonMargin;
      const buttonY = colorButtonMargin + index * (colorButtonSize + colorButtonMargin);
      
      if (x >= buttonX && x <= buttonX + colorButtonSize &&
          y >= buttonY && y <= buttonY + colorButtonSize) {
        setCurrentColor(colorObj.color);
        selectedColorRef.current = colorObj.color;
        setStatus(`Color changed to ${colorObj.name}!`);
      }
    });
  };

  const onHandResults = (results) => {
    const canvas = canvasRef.current;
    const drawCanvas = drawCanvasRef.current;
    
    if (!canvas || !drawCanvas) return;

    const ctx = canvas.getContext('2d');
    const drawCtx = drawCanvas.getContext('2d');
    
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Mirror the VIDEO for natural viewing
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Draw color palette on canvas
    colors.forEach((colorObj, index) => {
      const x = canvas.width - colorButtonMargin - colorButtonSize;
      const y = colorButtonMargin + index * (colorButtonSize + colorButtonMargin);
      
      ctx.fillStyle = colorObj.color;
      ctx.fillRect(x, y, colorButtonSize, colorButtonSize);
      
      ctx.strokeStyle = colorObj.color === selectedColorRef.current ? '#ffffff' : '#333333';
      ctx.lineWidth = colorObj.color === selectedColorRef.current ? 5 : 2;
      ctx.strokeRect(x, y, colorButtonSize, colorButtonSize);
    });

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      const landmarks = results.multiHandLandmarks[0];
      
      // Mirror hand landmarks for display
      const mirroredLandmarks = landmarks.map(landmark => ({
        x: 1 - landmark.x,
        y: landmark.y,
        z: landmark.z
      }));
      
      window.drawConnectors(ctx, mirroredLandmarks, window.HAND_CONNECTIONS, {
        color: '#00FF00',
        lineWidth: 2
      });
      window.drawLandmarks(ctx, mirroredLandmarks, {
        color: '#FF0000',
        lineWidth: 1
      });

      const indexTip = landmarks[8];
      const indexDip = landmarks[7];
      const indexPip = landmarks[6];
      const middleTip = landmarks[12];
      const thumbTip = landmarks[4];
      
      // Use MIRRORED coordinates for drawing to match the mirrored video
      const fingerX = (1 - indexTip.x) * drawCanvas.width;
      const fingerY = indexTip.y * drawCanvas.height;
      
      const isIndexUp = indexTip.y < indexPip.y && indexTip.y < indexDip.y;
      const isMiddleDown = middleTip.y > landmarks[10].y;
      
      const thumbX = (1 - thumbTip.x) * drawCanvas.width;
      const thumbY = thumbTip.y * drawCanvas.height;
      const distance = Math.sqrt(Math.pow(fingerX - thumbX, 2) + Math.pow(fingerY - thumbY, 2));
      const isPinching = distance < 50;
      
      // Draw finger position indicator (mirrored for display)
      const displayX = (1 - indexTip.x) * canvas.width;
      const displayY = indexTip.y * canvas.height;
      ctx.fillStyle = isPinching ? 'yellow' : 'red';
      ctx.beginPath();
      ctx.arc(displayX, displayY, 8, 0, 2 * Math.PI);
      ctx.fill();
      
      if (isPinching) {
        // Check color selection using mirrored coordinates
        const colorX = canvas.width - colorButtonMargin - colorButtonSize;
        colors.forEach((colorObj, index) => {
          const colorY = colorButtonMargin + index * (colorButtonSize + colorButtonMargin);
          
          if (displayX >= colorX && displayX <= colorX + colorButtonSize &&
              displayY >= colorY && displayY <= colorY + colorButtonSize) {
            setCurrentColor(colorObj.color);
            selectedColorRef.current = colorObj.color;
            setStatus(`Color changed to ${colorObj.name}!`);
          }
        });
        
        lastPointRef.current = null;
        isDrawingRef.current = false;
      } else if (isIndexUp && isMiddleDown) {
        if (lastPointRef.current && isDrawingRef.current) {
          drawCtx.strokeStyle = selectedColorRef.current;
          drawCtx.lineWidth = 10;
          drawCtx.lineCap = 'round';
          drawCtx.lineJoin = 'round';
          drawCtx.shadowBlur = 2;
          drawCtx.shadowColor = selectedColorRef.current;
          
          drawCtx.beginPath();
          drawCtx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
          drawCtx.lineTo(fingerX, fingerY);
          drawCtx.stroke();
        }
        
        lastPointRef.current = { x: fingerX, y: fingerY };
        isDrawingRef.current = true;
        setStatus('Drawing...');
      } else {
        lastPointRef.current = null;
        isDrawingRef.current = false;
        setStatus('Point to draw | Pinch thumb+index near colors to select');
      }
    }

    ctx.restore();
  };

  const clearCanvas = () => {
    const drawCanvas = drawCanvasRef.current;
    if (drawCanvas) {
      const ctx = drawCanvas.getContext('2d');
      ctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
      setStatus('Canvas cleared!');
    }
  };

  return (
    <div style={{ 
      minHeight: '100vh', 
      backgroundColor: '#1a1a1a', 
      color: 'white',
      padding: '20px',
      fontFamily: 'Arial, sans-serif'
    }}>
      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
        <h1 style={{ 
          fontSize: '48px', 
          fontWeight: 'bold', 
          marginBottom: '10px', 
          textAlign: 'center',
          background: 'linear-gradient(to right, #4ade80, #3b82f6)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent'
        }}>
          AI Air Canvas
        </h1>
        <p style={{ textAlign: 'center', color: '#9ca3af', marginBottom: '30px', fontSize: '18px' }}>
          Draw in the air with your hand!
        </p>
        
        <div style={{ 
          backgroundColor: '#2d2d2d', 
          borderRadius: '12px', 
          padding: '20px', 
          marginBottom: '20px' 
        }}>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '15px',
            marginBottom: '15px' 
          }}>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={startWebcam}
                disabled={isWebcamActive}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: isWebcamActive ? '#4b5563' : '#16a34a',
                  color: 'white',
                  padding: '12px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: isWebcamActive ? 'not-allowed' : 'pointer',
                  fontSize: '16px',
                  fontWeight: '500',
                  transition: 'all 0.2s'
                }}
              >
                <Camera size={20} />
                {isWebcamActive ? 'Webcam Active' : 'Start Webcam'}
              </button>
              
              <button
                onClick={clearCanvas}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: '#dc2626',
                  color: 'white',
                  padding: '12px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '16px',
                  fontWeight: '500',
                  transition: 'all 0.2s'
                }}
              >
                <Trash2 size={20} />
                Clear
              </button>
            </div>
            
            <div style={{ 
              fontSize: '16px',
              color: '#4ade80',
              fontWeight: '500'
            }}>
              Current Color: <span style={{ 
                display: 'inline-block',
                width: '24px',
                height: '24px',
                backgroundColor: currentColor,
                border: '3px solid white',
                borderRadius: '50%',
                verticalAlign: 'middle',
                marginLeft: '8px'
              }}></span>
            </div>
          </div>
          
          <div style={{ 
            fontSize: '14px', 
            color: '#9ca3af', 
            backgroundColor: '#3f3f46', 
            padding: '12px 16px', 
            borderRadius: '8px' 
          }}>
            <strong>Status:</strong> {status}
          </div>
        </div>

        <div style={{ 
          position: 'relative', 
          backgroundColor: 'black', 
          borderRadius: '12px', 
          overflow: 'hidden',
          width: '100%',
          paddingBottom: '56.25%'
        }}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ display: 'none' }}
          />
          
          <canvas
            ref={canvasRef}
            width={1280}
            height={720}
            style={{ 
              position: 'absolute', 
              top: 0, 
              left: 0, 
              width: '100%', 
              height: '100%',
              objectFit: 'contain'
            }}
          />
          
          <canvas
            ref={drawCanvasRef}
            width={1280}
            height={720}
            style={{ 
              position: 'absolute', 
              top: 0, 
              left: 0, 
              width: '100%', 
              height: '100%',
              objectFit: 'contain',
              pointerEvents: 'none'
            }}
          />
        </div>

        <div style={{ 
          marginTop: '30px', 
          backgroundColor: '#2d2d2d', 
          borderRadius: '12px', 
          padding: '20px' 
        }}>
          <h2 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '15px' }}>
            How to Use:
          </h2>
          <ol style={{ 
            paddingLeft: '20px', 
            lineHeight: '1.8',
            color: '#d1d5db'
          }}>
            <li>Click <strong>"Start Webcam"</strong> and allow camera access</li>
            <li>Show your hand to the camera (video is mirrored for natural viewing)</li>
            <li><strong>To Draw:</strong> Point with your index finger (only index up, others down) and move around</li>
            <li><strong>To Change Color:</strong> Pinch (thumb + index together) and move to the color buttons on the RIGHT side</li>
            <li>Watch the red/yellow dot to see where your finger is detected</li>
            <li>Click <strong>"Clear"</strong> to erase your drawing</li>
          </ol>
        </div>
      </div>
    </div>
  );
};

export default AirCanvas;