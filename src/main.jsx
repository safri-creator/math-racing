
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

import './style.css';

const isRace3DTest = false;

createRoot(document.getElementById('root')).render(
  isRace3DTest ? <Race3DTest /> : <App />
);
