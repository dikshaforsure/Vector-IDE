import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Loader2 } from 'lucide-react'
import Dashboard from './pages/Dashboard'
import ErrorBoundary from './components/ErrorBoundary'
import Toast from './components/Toast'
import { me } from './features/me'
import { setUserData } from './redux/userSlice'
import { on } from './utils/events'

// Loaded only when opened, so the first page doesn't download the editor.
const ProjectPage = lazy(() => import('./pages/ProjectPage'))
const SharedProject = lazy(() => import('./pages/SharedProject'))
const Plan = lazy(() => import('./pages/Plan'))

const Loading = () => (
  <div className='flex h-screen items-center justify-center bg-slate-50 dark:bg-[#07070c]'>
    <Loader2 size={28} className='animate-spin text-slate-400' aria-label="Loading" />
  </div>
)

function RequireUser({ children }) {
  const { userData } = useSelector(state => state.user)
  return userData ? children : <Navigate to="/" replace />
}

function App() {
  const dispatch = useDispatch()
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    const stop = on("logged-out", () => dispatch(setUserData(null)))
    me().then((user) => {
      dispatch(setUserData(user))
      setChecked(true)
    })
    return stop
  }, [dispatch])

  if (!checked) return <Loading />

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path='/' element={<Dashboard />} />
            <Route path='/project/:id' element={<RequireUser><ProjectPage /></RequireUser>} />
            <Route path='/p/:slug' element={<SharedProject />} />
            <Route path='/plan' element={<RequireUser><Plan /></RequireUser>} />
            <Route path='*' element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
      <Toast />
    </ErrorBoundary>
  )
}

export default App
