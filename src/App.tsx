/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';

// --- Constants ---
const LANES = 3;
const BASE_SPEED = 5;
const SPEED_INCREMENT = 0.0005;
const OBSTACLE_SPAWN_CHANCE = 0.02;
const MIN_OBSTACLE_GAP = 300;

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'START' | 'PLAYING' | 'GAMEOVER'>('START');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  
  // Game variables (refs to avoid re-renders)
  const playerLane = useRef(1); // 0, 1, 2
  const targetLane = useRef(1);
  const obstacles = useRef<{ x: number, y: number, lane: number, width: number, height: number }[]>([]);
  const gameSpeed = useRef(BASE_SPEED);
  const lastObstacleY = useRef(0);
  const animationFrameId = useRef<number>(0);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('sonsuz_serit_highscore');
    if (saved) setHighScore(parseInt(saved));
  }, []);

  const scoreRef = useRef(0);

  const startGame = () => {
    setGameState('PLAYING');
    setScore(0);
    scoreRef.current = 0;
    playerLane.current = 1;
    targetLane.current = 1;
    obstacles.current = [];
    gameSpeed.current = BASE_SPEED;
    lastObstacleY.current = 0;
  };

  const gameOver = () => {
    setGameState('GAMEOVER');
    const finalScore = Math.floor(scoreRef.current);
    setScore(finalScore);
    if (finalScore > highScore) {
      setHighScore(finalScore);
      localStorage.setItem('sonsuz_serit_highscore', finalScore.toString());
    }
    cancelAnimationFrame(animationFrameId.current);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (gameState !== 'PLAYING') return;
    if (e.key === 'ArrowLeft' && targetLane.current > 0) {
      targetLane.current -= 1;
    } else if (e.key === 'ArrowRight' && targetLane.current < LANES - 1) {
      targetLane.current += 1;
    }
  };

  const handleTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: TouchEvent) => {
    if (touchStartX.current === null || gameState !== 'PLAYING') return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchEndX - touchStartX.current;
    
    if (Math.abs(diff) > 30) {
      if (diff < 0 && targetLane.current > 0) {
        targetLane.current -= 1;
      } else if (diff > 0 && targetLane.current < LANES - 1) {
        targetLane.current += 1;
      }
    }
    touchStartX.current = null;
  };

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('touchstart', handleTouchStart);
    window.addEventListener('touchend', handleTouchEnd);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [gameState]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      const laneWidth = width / LANES;

      // 1. Update Game State
      gameSpeed.current += SPEED_INCREMENT;
      scoreRef.current += gameSpeed.current / 10;
      setScore(Math.floor(scoreRef.current));

      // Smooth lane transition
      playerLane.current += (targetLane.current - playerLane.current) * 0.2;

      // Obstacle Generation
      lastObstacleY.current += gameSpeed.current;
      if (lastObstacleY.current > MIN_OBSTACLE_GAP) {
        if (Math.random() < OBSTACLE_SPAWN_CHANCE * 5) { // Increased chance slightly for better flow
          // Rule: Never block all 3 lanes.
          const lanesToBlock = [];
          const numLanesToBlock = Math.floor(Math.random() * 2) + 1; // 1 or 2
          const availableLanes = [0, 1, 2];
          
          for (let i = 0; i < numLanesToBlock; i++) {
            const idx = Math.floor(Math.random() * availableLanes.length);
            lanesToBlock.push(availableLanes.splice(idx, 1)[0]);
          }

          lanesToBlock.forEach(lane => {
            obstacles.current.push({
              lane,
              x: lane * laneWidth + 10,
              y: -100,
              width: laneWidth - 20,
              height: 40
            });
          });
          lastObstacleY.current = 0;
        }
      }

      // Update Obstacles
      obstacles.current.forEach(obs => {
        obs.y += gameSpeed.current;
      });

      // Remove off-screen obstacles
      obstacles.current = obstacles.current.filter(obs => obs.y < height + 100);

      // Collision Detection
      const playerX = playerLane.current * laneWidth + laneWidth / 2;
      const playerY = height - 120;
      const playerW = 40;
      const playerH = 40;

      for (const obs of obstacles.current) {
        if (
          playerX - playerW / 2 < obs.x + obs.width &&
          playerX + playerW / 2 > obs.x &&
          playerY < obs.y + obs.height &&
          playerY + playerH > obs.y
        ) {
          gameOver();
          return;
        }
      }

      // 2. Draw
      ctx.clearRect(0, 0, width, height);

      // Background (Asphalt)
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(0, 0, width, height);

      // Lane lines (Perspective effect)
      ctx.strokeStyle = '#444';
      ctx.lineWidth = 2;
      for (let i = 1; i < LANES; i++) {
        ctx.beginPath();
        ctx.moveTo(i * laneWidth, 0);
        ctx.lineTo(i * laneWidth, height);
        ctx.stroke();
      }

      // Moving road stripes
      ctx.setLineDash([20, 40]);
      ctx.lineDashOffset = -score * 0.5;
      ctx.strokeStyle = '#555';
      for (let i = 1; i < LANES; i++) {
        ctx.beginPath();
        ctx.moveTo(i * laneWidth, 0);
        ctx.lineTo(i * laneWidth, height);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Draw Obstacles (Industrial Style)
      obstacles.current.forEach(obs => {
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(obs.x + 5, obs.y + 5, obs.width, obs.height);
        
        // Barrier (Yellow/Brick)
        ctx.fillStyle = obs.lane % 2 === 0 ? '#d97706' : '#b91c1c';
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        
        // Detail lines
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.strokeRect(obs.x + 2, obs.y + 2, obs.width - 4, obs.height - 4);
      });

      // Draw Player (Matte Square)
      const pX = playerLane.current * laneWidth + laneWidth / 2;
      const pY = height - 120;
      
      // Player Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(pX - 20 + 4, pY + 4, 40, 40);

      // Player Body
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(pX - 20, pY, 40, 40);
      
      // Player Detail (Minimalist)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(pX - 10, pY + 10, 20, 5);

      animationFrameId.current = requestAnimationFrame(render);
    };

    animationFrameId.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId.current);
  }, [gameState]);

  return (
    <div className="relative w-full h-screen bg-[#1a1a1a] flex flex-col items-center justify-center overflow-hidden font-sans text-slate-200">
      {/* Game Canvas */}
      <canvas
        ref={canvasRef}
        width={400}
        height={700}
        className="bg-[#222] shadow-2xl border-x border-slate-800/50 max-h-full"
      />

      {/* UI Overlays */}
      {gameState === 'START' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#1a1a1a]/95 backdrop-blur-sm p-8 text-center">
          <div className="mb-12">
            <h1 className="text-6xl font-black tracking-tighter text-white mb-2 uppercase">
              OYUNMABEDİ
            </h1>
            <p className="text-slate-500 font-mono text-sm tracking-widest uppercase">
              oyunmabedi.netlify.app
            </p>
          </div>
          
          <div className="space-y-6 max-w-xs w-full">
            <h2 className="text-3xl font-bold text-slate-300">SONSUZ ŞERİT</h2>
            <p className="text-slate-400 text-sm leading-relaxed">
              Endüstriyel bir dünyada sonsuz bir akış. Engellerden kaç, hıza ayak uydur.
            </p>
            
            <button
              onClick={startGame}
              className="w-full py-4 bg-slate-100 text-slate-900 font-bold rounded-none hover:bg-white transition-all transform hover:scale-105 active:scale-95 shadow-[8px_8px_0px_0px_rgba(255,255,255,0.1)]"
            >
              OYUNA BAŞLA
            </button>
            
            {highScore > 0 && (
              <p className="text-xs text-slate-500 font-mono">
                REKOR: {highScore.toLocaleString()}
              </p>
            )}
          </div>
        </div>
      )}

      {gameState === 'PLAYING' && (
        <div className="absolute top-8 left-0 right-0 z-10 flex flex-col items-center pointer-events-none">
          <div className="bg-white/5 backdrop-blur-md px-6 py-2 border border-white/10">
            <span className="text-4xl font-black font-mono tracking-tight">
              {score.toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {gameState === 'GAMEOVER' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-red-950/90 backdrop-blur-md p-8 text-center">
          <h2 className="text-5xl font-black text-white mb-4 uppercase italic">ÇARPIŞMA!</h2>
          <div className="mb-8 space-y-2">
            <p className="text-slate-300 text-lg">SKOR: {score.toLocaleString()}</p>
            <p className="text-slate-400 text-sm">REKOR: {highScore.toLocaleString()}</p>
          </div>
          
          <button
            onClick={startGame}
            className="px-12 py-4 bg-white text-slate-900 font-bold rounded-none hover:bg-slate-100 transition-all shadow-[8px_8px_0px_0px_rgba(255,255,255,0.2)]"
          >
            TEKRAR DENE
          </button>
          
          <button
            onClick={() => setGameState('START')}
            className="mt-4 text-slate-400 hover:text-white text-sm underline underline-offset-4"
          >
            ANA MENÜ
          </button>
        </div>
      )}

      {/* Controls Hint */}
      {gameState === 'PLAYING' && (
        <div className="absolute bottom-8 text-slate-600 text-[10px] font-mono uppercase tracking-[0.2em] pointer-events-none">
          SOL / SAĞ OKLARI VEYA KAYDIR
        </div>
      )}
    </div>
  );
}
