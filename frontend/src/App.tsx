import { Route, Routes } from 'react-router-dom'

import { AuthProvider } from './components/AuthProvider'
import { Layout } from './components/Layout'
import { RequireAuth } from './components/RequireAuth'
import { SurveyLayout } from './components/SurveyLayout'
import { AboutPage } from './pages/AboutPage'
import { AuthPage } from './pages/AuthPage'
import { CreateSurveyPage } from './pages/CreateSurveyPage'
import { FeedbackPage } from './pages/FeedbackPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SurveyDetailPage } from './pages/SurveyDetailPage'
import { SurveyListPage } from './pages/SurveyListPage'
import { SurveyResultsPage } from './pages/SurveyResultsPage'

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="login" element={<AuthPage key="login" />} />
          <Route path="register" element={<AuthPage key="register" register />} />
          <Route path="surveys" element={<SurveyLayout />}>
            <Route index element={<SurveyListPage />} />
            <Route path="new" element={<RequireAuth><CreateSurveyPage /></RequireAuth>} />
            <Route path=":surveyId" element={<RequireAuth><SurveyDetailPage /></RequireAuth>} />
            <Route path=":surveyId/results" element={<SurveyResultsPage />} />
          </Route>
          <Route path="feedback" element={<RequireAuth><FeedbackPage /></RequireAuth>} />
          <Route path="about" element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
