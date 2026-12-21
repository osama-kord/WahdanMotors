import { useEffect, useId, useLayoutEffect, useRef } from 'react'

// زرار الرجوع في المتصفح أو الموبايل يرجع خطوة واحدة بس:
// أي حاجة بتفتح فوق الصفحة (قائمة، فورم، صورة مكبّرة، تأكيد) بتاخد خطوة في الـ history،
// والرجوع بيقفلها هي الأول بدل ما يطلّعك من الصفحة كلها.
//
// كل خطوة بتشيل overlayDepth = عدد الحاجات المفتوحة. لما الرجوع ينزّلنا لعمق أقل،
// بنقفل اللي فوقه من الأعلى للأسفل. ولو اتقفلت من الزرار أو Esc، بنشيل خطوتها
// عشان الرجوع بعد كده ميحتاجش دوستين.

const stack = [] // ids of the open overlays, bottom → top
const closers = new Map()
let pendingBack = 0
let flushTimer = null

const depthNow = () => window.history.state?.overlayDepth || 0

// كل خطوة في الـ history بياخد رقم بيزيد، عشان نعرف الحركة كانت رجوع ولا لقدّام
let seqNow = 0
let seqMax = 0
if (typeof window !== 'undefined') {
  const h = window.history
  seqNow = h.state?.navSeq || 0
  seqMax = seqNow
  const origPush = h.pushState.bind(h)
  const origReplace = h.replaceState.bind(h)
  h.pushState = (state, title, url) => {
    seqMax += 1
    seqNow = seqMax
    return origPush({ ...(state || {}), navSeq: seqNow }, title, url)
  }
  h.replaceState = (state, title, url) => origReplace({ ...(state || {}), navSeq: seqNow }, title, url)
}

function push(id, close) {
  closers.set(id, close)
  stack.push(id)
  const state = { ...(window.history.state || {}), overlayDepth: stack.length }
  // واحدة اتقفلت وواحدة اتفتحت في نفس اللحظة: نستعمل نفس الخطوة بدل ما نرجع ونزوّد
  if (pendingBack > 0) {
    pendingBack -= 1
    window.history.replaceState(state, '')
  } else {
    window.history.pushState(state, '')
  }
}

function release(id) {
  closers.delete(id)
  const at = stack.indexOf(id)
  if (at === -1) return // اتقفلت بالرجوع، خطوتها راحت خلاص
  stack.splice(at, 1)
  pendingBack += 1
  clearTimeout(flushTimer)
  flushTimer = setTimeout(() => {
    // لو حصل تنقّل لصفحة تانية في النص، الخطوة الحالية مش بتاعتنا: منرجعش ونلغي التنقّل
    const n = Math.min(pendingBack, depthNow() - stack.length)
    pendingBack = 0
    if (n > 0) window.history.go(-n)
  }, 0)
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const depth = depthNow()
    const seq = window.history.state?.navSeq || 0
    const dir = seq >= seqNow ? 1 : -1
    seqNow = seq
    seqMax = Math.max(seqMax, seq)
    // خطوة لحاجة اتقفلت قبل كده (زي فورم اتقفل بالرجوع ودوست لقدّام): مفيش حاجة تتفتح،
    // فنعدّيها في نفس الاتجاه بدل ما الزرار يبان كأنه ما عملش حاجة
    if (depth > stack.length) {
      window.history.go(dir)
      if (dir > 0) {
        // مفيش خطوة بعدها: نرجع للي كنا فيه
        setTimeout(() => { if ((window.history.state?.navSeq || 0) === seq) window.history.go(-1) }, 80)
      }
      return
    }
    while (stack.length > depth) {
      const id = stack.pop()
      const close = closers.get(id)
      closers.delete(id)
      // onClose ممكن يرجّع false (مثلًا فورم فيه كتابة والمستخدم اختار يكمّل): تفضل مفتوحة بخطوة جديدة
      Promise.resolve(close?.()).then((stayed) => {
        if (stayed === false && !stack.includes(id)) push(id, close)
      })
    }
  })
}

/** Back closes this overlay while `open` is true. onClose may return false to stay open. */
export function useBackClose(open, onClose) {
  const id = useId()
  const ref = useRef(onClose)
  useLayoutEffect(() => {
    ref.current = onClose
  })
  useEffect(() => {
    if (!open) return undefined
    push(id, () => ref.current?.())
    return () => release(id)
  }, [open, id])
}

/** True while the current history step belongs to an open overlay (menu, drawer...). */
export const onOverlayStep = () => depthNow() > 0
