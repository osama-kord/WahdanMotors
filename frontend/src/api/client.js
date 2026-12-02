import axios from 'axios'

const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 20000 })

let csrfToken = null

async function fetchCsrfToken() {
  const res = await axios.get('/api/auth/csrf/', { withCredentials: true })
  csrfToken = res.data.csrfToken
  return csrfToken
}

api.interceptors.request.use(async (config) => {
  if (['post', 'put', 'patch', 'delete'].includes(config.method)) {
    config.headers['X-CSRFToken'] = csrfToken || (await fetchCsrfToken())
  }
  return config
})

api.interceptors.response.use(undefined, async (error) => {
  const { response, config } = error
  if (response?.status === 403 && config && !config._retried) {
    config._retried = true
    config.headers['X-CSRFToken'] = await fetchCsrfToken()
    return api.request(config)
  }
  return Promise.reject(error)
})

export default api