import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './polish.css';
import 'katex/dist/katex.min.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
import './circuit.css';
import './tuning.css';
import './paddock.css';
