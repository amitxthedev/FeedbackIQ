import { Route, Routes } from 'react-router-dom'
import { AppLayout, ProductGate, ProtectedRoute } from './components/layout'
import AdminPanelPage from './pages/AdminPanelPage'
import AiAnalysisPage from './pages/AiAnalysisPage'
import AiAssistantPage from './pages/AiAssistantPage'
import DashboardPage from './pages/DashboardPage'
import DataSourcesPage from './pages/DataSourcesPage'
import FeatureRequestsPage from './pages/FeatureRequestsPage'
import FeedbackDetailPage from './pages/FeedbackDetailPage'
import FeedbackExplorerPage from './pages/FeedbackExplorerPage'
import ImportHistoryPage from './pages/ImportHistoryPage'
import IssueTrackingPage from './pages/IssueTrackingPage'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import MlEvaluationPage from './pages/MlEvaluationPage'
import NotFoundPage from './pages/NotFoundPage'
import ProductDetailsPage from './pages/ProductDetailsPage'
import ProductsPage from './pages/ProductsPage'
import PublicFeedbackPage from './pages/PublicFeedbackPage'
import RegisterPage from './pages/RegisterPage'
import SettingsPage from './pages/SettingsPage'
import TrendAnalyticsPage from './pages/TrendAnalyticsPage'

export default function App() {
  return (
    <Routes>
      {/* Public pages */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/public/feedback/:publicKey" element={<PublicFeedbackPage />} />

      {/* Authenticated application shell */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/:productId" element={<ProductDetailsPage />} />
          <Route
            path="/products/:productId/feedback"
            element={<ProductGate><FeedbackExplorerPage /></ProductGate>}
          />
          <Route
            path="/products/:productId/issues"
            element={<ProductGate><IssueTrackingPage /></ProductGate>}
          />
          <Route
            path="/products/:productId/features"
            element={<ProductGate><FeatureRequestsPage /></ProductGate>}
          />
          <Route
            path="/products/:productId/analytics"
            element={<ProductGate><TrendAnalyticsPage /></ProductGate>}
          />
          <Route
            path="/products/:productId/analysis"
            element={<ProductGate><AiAnalysisPage /></ProductGate>}
          />
          <Route
            path="/products/:productId/assistant"
            element={<ProductGate><AiAssistantPage /></ProductGate>}
          />
          <Route path="/feedback/:feedbackId" element={<FeedbackDetailPage />} />
          <Route path="/imports" element={<ProductGate><ImportHistoryPage /></ProductGate>} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Admin-only routes */}
        <Route element={<ProtectedRoute adminOnly />}>
          <Route element={<AppLayout />}>
            <Route path="/admin" element={<AdminPanelPage />} />
            <Route path="/ml" element={<MlEvaluationPage />} />
            <Route path="/sources" element={<DataSourcesPage />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}