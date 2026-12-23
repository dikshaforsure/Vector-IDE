import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { Provider } from 'react-redux'
import { store } from './redux/store.js'

// Set before the first paint so pages don't flash in the wrong theme.
document.documentElement.classList.toggle("dark",window.localStorage.getItem("theme")!=="light")

createRoot(document.getElementById('root')).render(
<Provider store={store}>
  <App />
</Provider>
  
  
)
