import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { LandingPage } from './pages/LandingPage';
import { JoinPage } from './pages/JoinPage';
import { LobbyPage } from './pages/LobbyPage';
import { PlayPage } from './pages/PlayPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ResultsPage } from './pages/ResultsPage';
import { HostLoginPage } from './pages/HostLoginPage';
import { HostDashboardPage } from './pages/HostDashboardPage';
import { HostLivePage } from './pages/HostLivePage';
import { DisplayPage } from './pages/DisplayPage';

export const App: React.FC = () => {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/room/:code" element={<LobbyPage />} />
          <Route path="/play/:code" element={<PlayPage />} />
          <Route path="/leaderboard/:code" element={<LeaderboardPage />} />
          <Route path="/results/:code" element={<ResultsPage />} />
          <Route path="/host/login" element={<HostLoginPage />} />
          <Route path="/host/dashboard" element={<HostDashboardPage />} />
          <Route path="/host/:code" element={<HostLivePage />} />
          <Route path="/display/:code" element={<DisplayPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
};

export default App;
