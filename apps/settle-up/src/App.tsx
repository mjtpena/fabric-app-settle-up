import { Route, Routes } from 'react-router-dom';

import { AboutPage } from './pages/AboutPage';
import { CurrencyDrawerPage } from './pages/CurrencyDrawerPage';
import { HomePage } from './pages/HomePage';
import { ReceiptSpikePage } from './pages/ReceiptSpikePage';
import { SettlePage } from './pages/SettlePage';
import { StatementPage } from './pages/StatementPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/spike" element={<ReceiptSpikePage />} />
      <Route path="/settle" element={<SettlePage />} />
      <Route path="/statement" element={<StatementPage />} />
      <Route path="/currencies" element={<CurrencyDrawerPage />} />
      <Route path="/about" element={<AboutPage />} />
    </Routes>
  );
}
