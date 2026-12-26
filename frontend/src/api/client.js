import axios from 'axios'
import i18n from '../i18n'

const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 45000 })

// السيرفر بيرجّع رسائل الخطأ بلغة الواجهة، فبنقولّه الواجهة على أي لغة
api.interceptors.request.use((config) => {
  config.headers['Accept-Language'] = i18n.language || 'ar'
  return config
})

// PHP مبيقراش ملفات multipart في PATCH/PUT، فالتعديل اللي فيه صورة كان بيوصل فاضي.
// الحل المعتمد في Laravel: نبعته POST ومعاه _method، والراوت بيتعامل معاه كـ PATCH عادي.
api.interceptors.request.use((config) => {
  if ((config.method === 'patch' || config.method === 'put') && config.data instanceof FormData) {
    config.data.set('_method', config.method.toUpperCase())
    config.method = 'post'
  }
  return config
})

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
  if ((response?.status === 403 || response?.status === 419) && config && !config._retried) {
    config._retried = true
    config.headers['X-CSRFToken'] = await fetchCsrfToken()
    return api.request(config)
  }
  // 403 بعد إعادة المحاولة في اللوحة: يا إما مفيش صلاحية، يا إما الجلسة خلصت (كلمة المرور اتغيرت من جهاز تاني)
  if (response?.status === 403 && config?.url?.startsWith('/admin/')) window.dispatchEvent(new Event('admin-forbidden'))
  return Promise.reject(error)
})

export default api