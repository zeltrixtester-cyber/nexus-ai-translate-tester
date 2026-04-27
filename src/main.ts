import './style.css'

type ClipKey = 'hello' | 'thanks' | 'plan'
type AdminAction = 'force-mute' | 'force-camera-off' | 'remove'
type JoinStatus = 'pending' | 'approved' | 'declined'

type Participant = {
  id: string
  name: string
  email: string
  isHost: boolean
  mic: boolean
  camera: boolean
  handRaised: boolean
  lastReaction?: string
  reactionAt?: number
  reactionId?: string
  lastSeen: number
  snapshot?: string
}

type ChatMessage = {
  id: string
  userId: string
  userName: string
  text: string
  sentAt: number
}

type JoinRequest = {
  id: string
  userId: string
  roomId: string
  name: string
  email: string
  status: JoinStatus
  createdAt: number
}

const LANGUAGE_OPTIONS = [
  'English', 'Urdu', 'Hindi', 'Arabic', 'French', 'Spanish', 'Portuguese', 'German', 'Italian',
  'Dutch', 'Russian', 'Turkish', 'Persian', 'Pashto', 'Punjabi', 'Bengali', 'Tamil', 'Telugu',
  'Malayalam', 'Gujarati', 'Marathi', 'Kannada', 'Sinhala', 'Nepali', 'Chinese (Mandarin)',
  'Chinese (Cantonese)', 'Japanese', 'Korean', 'Thai', 'Vietnamese', 'Indonesian', 'Malay',
  'Filipino', 'Swahili', 'Amharic', 'Somali', 'Yoruba', 'Igbo', 'Hausa', 'Zulu', 'Greek',
  'Polish', 'Czech', 'Slovak', 'Hungarian', 'Romanian', 'Bulgarian', 'Serbian', 'Croatian',
  'Ukrainian', 'Danish', 'Swedish', 'Norwegian', 'Finnish', 'Icelandic', 'Hebrew', 'Azerbaijani',
  'Kazakh', 'Uzbek', 'Kyrgyz', 'Tajik', 'Mongolian', 'Georgian', 'Armenian', 'Albanian',
  'Slovenian', 'Lithuanian', 'Latvian', 'Estonian', 'Irish', 'Scottish Gaelic', 'Welsh',
  'Catalan', 'Basque', 'Galician', 'Afrikaans', 'Maori', 'Samoan', 'Hawaiian', 'Lao', 'Khmer',
  'Burmese', 'Fijian', 'Luxembourgish', 'Maltese',
]

const translatedPhrases: Record<string, Record<ClipKey, string>> = {
  English: { hello: 'Hello everyone, welcome to Nexus AI Meet.', thanks: 'Thank you for joining the meeting.', plan: 'Today we are discussing the launch plan.' },
  Urdu: { hello: 'Assalam o Alaikum sab ko, Nexus AI Meet mein khush amdeed.', thanks: 'Meeting join karne ka shukriya.', plan: 'Aaj hum launch plan discuss kar rahe hain.' },
  Hindi: { hello: 'Namaste sabhi ko, Nexus AI Meet mein swagat hai.', thanks: 'Meeting join karne ke liye dhanyavaad.', plan: 'Aaj hum launch plan par charcha kar rahe hain.' },
  Arabic: { hello: 'Marhaban biljamee, ahlan bikum fi Nexus AI Meet.', thanks: 'Shukran liindimamikum ila alijtimaa.', plan: 'Al-yawm nunaqish khuttat al-itlaq.' },
}

const ROOM_PREFIX = 'nexus-room'
const HEARTBEAT_MS = 3500
const SNAPSHOT_MS = 5000
const PRESENCE_TTL_MS = 15000

const url = new URL(window.location.href)
const roomId = url.searchParams.get('room')?.trim() ?? ''
const hostFlag = url.searchParams.get('host') === '1'
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || ((window.navigator as { standalone?: boolean }).standalone === true)
const appUserId = getOrCreateSessionId()

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) throw new Error('Unable to find app container.')

const savedName = localStorage.getItem('nexus-display-name') ?? ''
const savedEmail = localStorage.getItem('nexus-email') ?? ''

app.innerHTML = `
<main class="layout">
  <header class="topbar">
    <div>
      <p class="eyebrow">Made by Zeltrix Global TechCompany</p>
      <h1>Nexus AI Meet</h1>
  </div>
    <button id="installBtn" class="install-btn ${isStandalone ? 'hidden' : ''}" disabled>Install App</button>
  </header>

  <section id="homeLobby" class="${roomId ? 'hidden' : ''}">
    <article class="panel">
      <h2>Start or Join Meeting</h2>
      <p>Create a host link or join using existing room link.</p>
      <label>Your Name<input id="displayName" placeholder="Enter your name" value="${escapeAttribute(savedName)}" /></label>
      <div class="lobby-actions">
        <button id="createRoomBtn" class="primary-btn">Create Host Link</button>
  </div>
      <label>Meeting Link<input id="roomLinkInput" placeholder="Paste meeting link here" /></label>
      <button id="joinRoomBtn" class="control-btn">Open Link</button>
    </article>
</section>

  <section id="joinGate" class="join-gate ${roomId ? '' : 'hidden'}">
    <article class="panel centered">
      <h2>Meeting Access Verification</h2>
      <div id="joinStep1" class="join-step">
        <p>Step 1: Enter name and email.</p>
        <label>Your Name<input id="joinName" value="${escapeAttribute(savedName)}" placeholder="Your full name" /></label>
        <label>Your Email<input id="joinEmail" value="${escapeAttribute(savedEmail)}" placeholder="you@example.com" /></label>
        <button id="googleContinueBtn" class="control-btn">Continue with Google</button>
        <button id="sendOtpBtn" class="primary-btn">Send 6 Digit Code</button>
      </div>
      <div id="joinStep2" class="join-step hidden">
        <p>Step 2: Enter code sent to your email.</p>
        <label>Verification Code<input id="otpInput" maxlength="6" placeholder="Enter OTP code" /></label>
        <button id="verifyOtpBtn" class="primary-btn">Verify Code</button>
  </div>
      <div id="joinStep3" class="join-step hidden">
        <p>Step 3: Wait for host approval.</p>
        <p id="joinStatus" class="join-status">Waiting for host approval...</p>
        <button id="retryJoinBtn" class="control-btn hidden">Retry Request</button>
  </div>
    </article>
</section>

  <section id="meetingApp" class="meeting-grid hidden">
    <article class="video-stage">
      <div class="stage-head">
        <h2 id="roomTitle">Meeting Room</h2>
        <p>Camera • Mic • Speaker • Live translation • Chat</p>
        <p class="meeting-meta">Share this link: <a id="shareLink" href="#"></a></p>
      </div>

      <video id="localVideo" class="local-video" autoplay muted playsinline></video>
      <p id="deviceError" class="error-msg hidden"></p>

      <div class="controls">
        <button class="control-btn" id="micToggle">Mute Mic</button>
        <button class="control-btn" id="cameraToggle">Turn Off Camera</button>
        <button class="control-btn" id="speakerToggle">Speaker On</button>
        <button class="control-btn" id="handRaiseBtn">Raise Hand</button>
        <button class="control-btn" id="copyLinkBtn">Copy Invite Link</button>
      </div>
      <div class="reaction-bar">
        <button class="control-btn reaction-btn" data-reaction="👏">👏</button>
        <button class="control-btn reaction-btn" data-reaction="👍">👍</button>
        <button class="control-btn reaction-btn" data-reaction="🔥">🔥</button>
        <button class="control-btn reaction-btn" data-reaction="🎉">🎉</button>
        <button class="control-btn reaction-btn" data-reaction="❤️">❤️</button>
      </div>
      <div id="reactionFeed" class="reaction-feed"></div>

      <div class="participants-head">
        <h3>Participants</h3>
        <span id="participantCount">0 joined</span>
      </div>
      <div id="participantsGrid" class="tiles"></div>
    </article>

    <aside class="translation-panel">
      <div class="panel-head">
        <h3>Voice Editor & AI Translation</h3>
        <button id="autoAllowBtn" class="control-btn hidden">Auto Allow</button>
      </div>
      <label>Speaker Language<select id="speakerLanguage"></select></label>
      <label>Listener Language<select id="listenerLanguage"></select></label>
      <label>Select Voice Clip
        <select id="voiceClip">
          <option value="hello">Greeting</option>
          <option value="thanks">Thanks</option>
          <option value="plan">Launch Plan</option>
        </select>
      </label>
      <button id="translateBtn" class="primary-btn">Translate & Speak</button>
      <div class="result">
        <p><strong>Original</strong></p><p id="originalText">-</p>
        <p><strong>Translated Output</strong></p><p id="translatedText">-</p>
      </div>

      <div class="chat-panel">
        <h3>Messages</h3>
        <div id="chatMessages" class="chat-messages"></div>
        <div class="chat-input-wrap">
          <input id="chatInput" placeholder="Type your message" />
          <button id="sendChatBtn" class="primary-btn">Send</button>
        </div>
      </div>
    </aside>

    <section id="hostPopup" class="host-popup hidden">
      <h4>Join Requests</h4>
      <div id="hostPopupContent" class="host-popup-content"></div>
    </section>
  </section>
</main>
`

const state = {
  roomId,
  isHost: hostFlag,
  isApproved: hostFlag,
  mic: true,
  camera: true,
  speaker: true,
  handRaised: false,
  autoAllow: false,
  name: savedName || `Guest-${appUserId.slice(0, 4)}`,
  email: savedEmail,
  stream: null as MediaStream | null,
  roomChannel: null as BroadcastChannel | null,
  heartbeatTimer: 0 as number | undefined,
  snapshotTimer: 0 as number | undefined,
  joinPollTimer: 0 as number | undefined,
}

const homeLobby = byId<HTMLDivElement>('homeLobby')
const joinGate = byId<HTMLDivElement>('joinGate')
const meetingApp = byId<HTMLDivElement>('meetingApp')
const installBtn = byId<HTMLButtonElement>('installBtn')
const createRoomBtn = byId<HTMLButtonElement>('createRoomBtn')
const joinRoomBtn = byId<HTMLButtonElement>('joinRoomBtn')
const roomLinkInput = byId<HTMLInputElement>('roomLinkInput')
const displayNameInput = byId<HTMLInputElement>('displayName')
const joinNameInput = byId<HTMLInputElement>('joinName')
const joinEmailInput = byId<HTMLInputElement>('joinEmail')
const joinStep1 = byId<HTMLDivElement>('joinStep1')
const joinStep2 = byId<HTMLDivElement>('joinStep2')
const joinStep3 = byId<HTMLDivElement>('joinStep3')
const googleContinueBtn = byId<HTMLButtonElement>('googleContinueBtn')
const sendOtpBtn = byId<HTMLButtonElement>('sendOtpBtn')
const verifyOtpBtn = byId<HTMLButtonElement>('verifyOtpBtn')
const otpInput = byId<HTMLInputElement>('otpInput')
const joinStatus = byId<HTMLParagraphElement>('joinStatus')
const retryJoinBtn = byId<HTMLButtonElement>('retryJoinBtn')

const roomTitle = byId<HTMLHeadingElement>('roomTitle')
const shareLink = byId<HTMLAnchorElement>('shareLink')
const copyLinkBtn = byId<HTMLButtonElement>('copyLinkBtn')
const micToggle = byId<HTMLButtonElement>('micToggle')
const cameraToggle = byId<HTMLButtonElement>('cameraToggle')
const speakerToggle = byId<HTMLButtonElement>('speakerToggle')
const handRaiseBtn = byId<HTMLButtonElement>('handRaiseBtn')
const localVideo = byId<HTMLVideoElement>('localVideo')
const participantCount = byId<HTMLSpanElement>('participantCount')
const participantsGrid = byId<HTMLDivElement>('participantsGrid')
const deviceError = byId<HTMLParagraphElement>('deviceError')
const autoAllowBtn = byId<HTMLButtonElement>('autoAllowBtn')
const reactionFeed = byId<HTMLDivElement>('reactionFeed')

const speakerLanguage = byId<HTMLSelectElement>('speakerLanguage')
const listenerLanguage = byId<HTMLSelectElement>('listenerLanguage')
const voiceClip = byId<HTMLSelectElement>('voiceClip')
const translateBtn = byId<HTMLButtonElement>('translateBtn')
const originalText = byId<HTMLParagraphElement>('originalText')
const translatedText = byId<HTMLParagraphElement>('translatedText')

const chatInput = byId<HTMLInputElement>('chatInput')
const sendChatBtn = byId<HTMLButtonElement>('sendChatBtn')
const chatMessages = byId<HTMLDivElement>('chatMessages')

const hostPopup = byId<HTMLDivElement>('hostPopup')
const hostPopupContent = byId<HTMLDivElement>('hostPopupContent')

wireServiceWorker()
wireInstallPrompt()
wireLobby()
wireJoinGate()
wireMeetingControls()
populateLanguageSelects()

if (state.roomId) {
  initRoomChannel()
  if (state.isHost) {
    state.isApproved = true
    setAuthenticatedSession()
    openMeetingView()
  } else {
    if (hasAuthenticatedSession()) {
      state.isApproved = true
      state.name = savedName || state.name
      state.email = savedEmail || state.email
      openMeetingView()
    } else {
      showJoinGate()
      pollJoinStatus()
    }
  }
}

function wireLobby(): void {
  createRoomBtn?.addEventListener('click', () => {
    const name = sanitizeName(displayNameInput?.value)
    localStorage.setItem('nexus-display-name', name)
    const newRoom = createRoomCode()
    window.location.href = `${window.location.origin}${window.location.pathname}?room=${newRoom}&host=1`
  })

  joinRoomBtn?.addEventListener('click', () => {
    const name = sanitizeName(displayNameInput?.value)
    localStorage.setItem('nexus-display-name', name)
    const raw = roomLinkInput?.value.trim() || ''
    if (!raw) return alert('Please paste a meeting link.')
    try {
      const parsed = new URL(raw)
      parsed.searchParams.delete('host')
      window.location.href = parsed.toString()
    } catch {
      alert('Invalid meeting link.')
    }
  })
}

function wireJoinGate(): void {
  googleContinueBtn?.addEventListener('click', () => {
    startGoogleContinue()
  })

  sendOtpBtn?.addEventListener('click', async () => {
    const email = (joinEmailInput?.value || '').trim().toLowerCase()
    if (!isValidEmail(email)) {
      setJoinStatus('Enter valid email first.')
      return
    }
    const name = sanitizeName(joinNameInput?.value)
    localStorage.setItem('nexus-display-name', name)
    await sendOtp(email)
  })

  verifyOtpBtn?.addEventListener('click', async () => {
    const name = sanitizeName(joinNameInput?.value)
    const email = (joinEmailInput?.value || '').trim().toLowerCase()
    const code = (otpInput?.value || '').trim()
    if (!name || !isValidEmail(email)) {
      setJoinStatus('Name and valid email are required.')
      return
    }
    const verified = await verifyOtp(email, code)
    if (!verified) {
      setJoinStatus('Invalid or expired code. Request new OTP.')
      return
    }
    state.name = name
    state.email = email
    localStorage.setItem('nexus-display-name', name)
    localStorage.setItem('nexus-email', email)
    setAuthenticatedSession()
    createJoinRequest()
    setJoinStatus('Request sent. Waiting for host approval...')
    showJoinStep(3)
    startJoinPolling()
    retryJoinBtn?.classList.add('hidden')
  })

  retryJoinBtn?.addEventListener('click', () => {
    createJoinRequest()
    setJoinStatus('Request re-sent. Waiting for host approval...')
    startJoinPolling()
    retryJoinBtn?.classList.add('hidden')
  })
}

function wireMeetingControls(): void {
  micToggle?.addEventListener('click', () => {
    state.mic = !state.mic
    toggleTrack('audio', state.mic)
    updateMediaButtons()
    upsertPresence()
  })
  cameraToggle?.addEventListener('click', () => {
    state.camera = !state.camera
    toggleTrack('video', state.camera)
    updateMediaButtons()
    upsertPresence()
  })
  speakerToggle?.addEventListener('click', () => {
    state.speaker = !state.speaker
    updateMediaButtons()
  })
  handRaiseBtn?.addEventListener('click', () => {
    state.handRaised = !state.handRaised
    updateMediaButtons()
    upsertPresence()
  })
  copyLinkBtn?.addEventListener('click', async () => {
    if (!state.roomId) return
    const link = `${window.location.origin}${window.location.pathname}?room=${state.roomId}`
    await navigator.clipboard.writeText(link)
    copyLinkBtn.textContent = 'Copied'
    window.setTimeout(() => {
      if (copyLinkBtn) copyLinkBtn.textContent = 'Copy Invite Link'
    }, 1200)
  })
  translateBtn?.addEventListener('click', () => {
    const clip = (voiceClip?.value || 'hello') as ClipKey
    const source = speakerLanguage?.value || 'Urdu'
    const target = listenerLanguage?.value || 'English'
    const sourceSentence = getTranslatedSentence(source, clip)
    const targetSentence = getTranslatedSentence(target, clip)
    if (originalText) originalText.textContent = sourceSentence
    if (translatedText) translatedText.textContent = targetSentence
    if (state.speaker && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(targetSentence))
    }
  })
  sendChatBtn?.addEventListener('click', sendChat)
  document.querySelectorAll<HTMLButtonElement>('.reaction-btn').forEach((button) => {
    button.addEventListener('click', () => {
      const reaction = button.dataset.reaction || ''
      if (!reaction) return
      setReaction(reaction)
    })
  })
  chatInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') sendChat()
  })
  autoAllowBtn?.addEventListener('click', () => {
    state.autoAllow = !state.autoAllow
    autoAllowBtn.textContent = state.autoAllow ? 'Dont Allow' : 'Auto Allow'
    localStorage.setItem(requestAutoAllowKey(), state.autoAllow ? '1' : '0')
    if (state.autoAllow) {
      approveAllPending()
    }
  })
}

function initRoomChannel(): void {
  state.roomChannel = new BroadcastChannel(`${ROOM_PREFIX}-${state.roomId}`)
  state.roomChannel.onmessage = (event: MessageEvent) => {
    const payload = event.data as { type?: string; targetId?: string; action?: AdminAction }
    if (payload.type === 'presence-updated') renderParticipants()
    if (payload.type === 'chat-updated') renderChat()
    if (payload.type === 'requests-updated') renderHostPopup()
    if (payload.type === 'join-status' && payload.targetId === appUserId) pollJoinStatus()
    if (payload.type === 'admin-action' && payload.targetId === appUserId && payload.action) {
      handleAdminAction(payload.action)
    }
  }
}

function showJoinGate(): void {
  homeLobby?.classList.add('hidden')
  meetingApp?.classList.add('hidden')
  joinGate?.classList.remove('hidden')
}

function openMeetingView(): void {
  joinGate?.classList.add('hidden')
  homeLobby?.classList.add('hidden')
  meetingApp?.classList.remove('hidden')
  if (roomTitle) roomTitle.textContent = `Meeting Room: ${state.roomId}`
  const link = `${window.location.origin}${window.location.pathname}?room=${state.roomId}`
  if (shareLink) {
    shareLink.textContent = link
    shareLink.href = link
  }
  autoAllowBtn?.classList.toggle('hidden', !state.isHost)
  if (state.isHost) {
    state.autoAllow = localStorage.getItem(requestAutoAllowKey()) === '1'
    if (autoAllowBtn) autoAllowBtn.textContent = state.autoAllow ? 'Dont Allow' : 'Auto Allow'
    renderHostPopup()
  }
  void setupMedia()
  renderChat()
  renderParticipants()
  startHeartbeat()
}

function startHeartbeat(): void {
  if (state.heartbeatTimer) window.clearInterval(state.heartbeatTimer)
  state.heartbeatTimer = window.setInterval(() => {
    upsertPresence()
    cleanupStaleParticipants()
    renderParticipants()
    if (state.isHost) renderHostPopup()
  }, HEARTBEAT_MS)
}

function pollJoinStatus(): void {
  const request = getJoinRequestByUser()
  if (!request) {
    setJoinStatus('Waiting for host approval...')
    return
  }
  if (request.status === 'approved') {
    state.isApproved = true
    setAuthenticatedSession()
    setJoinStatus('Approved by host. Entering meeting...')
    stopJoinPolling()
    openMeetingView()
  } else if (request.status === 'declined') {
    setJoinStatus('Host declined request. Retry or contact host.')
    retryJoinBtn?.classList.remove('hidden')
    stopJoinPolling()
  } else {
    setJoinStatus('Waiting for host approval...')
  }
}

function createJoinRequest(): void {
  if (!state.roomId) return
  const all = readJoinRequests()
  const existing = all.find((request) => request.userId === appUserId && request.roomId === state.roomId)
  const next: JoinRequest = existing
    ? { ...existing, name: state.name, email: state.email, status: 'pending', createdAt: Date.now() }
    : { id: crypto.randomUUID(), userId: appUserId, roomId: state.roomId, name: state.name, email: state.email, status: 'pending', createdAt: Date.now() }
  const filtered = all.filter((request) => request.id !== next.id)
  filtered.push(next)
  writeJoinRequests(filtered)
  state.roomChannel?.postMessage({ type: 'requests-updated' })
}

function renderHostPopup(): void {
  if (!state.isHost || !hostPopup || !hostPopupContent) return
  const pending = readJoinRequests().filter((request) => request.roomId === state.roomId && request.status === 'pending')
  if (state.autoAllow && pending.length) {
    approveAllPending()
    return
  }
  hostPopup.classList.toggle('hidden', pending.length === 0)
  if (!pending.length) return
  hostPopupContent.innerHTML = pending
    .map((request) => `
      <article class="request-card">
        <p><strong>${escapeHtml(request.name)}</strong></p>
        <p>${escapeHtml(request.email)}</p>
        <div class="request-actions">
          <button data-req="${request.id}" data-action="accept">Accept</button>
          <button data-req="${request.id}" data-action="decline" class="danger">Decline</button>
        </div>
      </article>
    `)
    .join('')
  hostPopupContent.querySelectorAll<HTMLButtonElement>('button[data-req]').forEach((button) => {
    button.addEventListener('click', () => {
      const requestId = button.dataset.req || ''
      const action = button.dataset.action || 'accept'
      if (action === 'accept') updateJoinRequest(requestId, 'approved')
      if (action === 'decline') updateJoinRequest(requestId, 'declined')
    })
  })
}

function approveAllPending(): void {
  const all = readJoinRequests()
  let changed = false
  const updated = all.map((request) => {
    if (request.roomId === state.roomId && request.status === 'pending') {
      changed = true
      return { ...request, status: 'approved' as JoinStatus }
    }
    return request
  })
  if (!changed) return
  writeJoinRequests(updated)
  state.roomChannel?.postMessage({ type: 'requests-updated' })
  state.roomChannel?.postMessage({ type: 'join-status' })
  renderHostPopup()
}

function updateJoinRequest(requestId: string, status: JoinStatus): void {
  const all = readJoinRequests().map((request) => (request.id === requestId ? { ...request, status } : request))
  writeJoinRequests(all)
  state.roomChannel?.postMessage({ type: 'requests-updated' })
  state.roomChannel?.postMessage({ type: 'join-status' })
  renderHostPopup()
}

function getJoinRequestByUser(): JoinRequest | undefined {
  return readJoinRequests().find((request) => request.userId === appUserId && request.roomId === state.roomId)
}

async function setupMedia(): Promise<void> {
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true })
    if (localVideo) localVideo.srcObject = state.stream
    state.mic = true
    state.camera = true
    hideDeviceError()
  } catch {
    state.mic = false
    state.camera = false
    showDeviceError('Allow camera/mic permission to use meeting media features.')
  }
  updateMediaButtons()
  upsertPresence()
  if (state.snapshotTimer) window.clearInterval(state.snapshotTimer)
  state.snapshotTimer = window.setInterval(() => {
    if (!state.camera || !localVideo) return
    const snapshot = captureFrame(localVideo)
    if (snapshot) upsertPresence(snapshot)
  }, SNAPSHOT_MS)
}

function updateMediaButtons(): void {
  if (micToggle) micToggle.textContent = state.mic ? 'Mute Mic' : 'Unmute Mic'
  if (cameraToggle) cameraToggle.textContent = state.camera ? 'Turn Off Camera' : 'Turn On Camera'
  if (speakerToggle) speakerToggle.textContent = state.speaker ? 'Speaker On' : 'Speaker Off'
  if (handRaiseBtn) handRaiseBtn.textContent = state.handRaised ? 'Lower Hand' : 'Raise Hand'
}

function toggleTrack(kind: 'audio' | 'video', enabled: boolean): void {
  const tracks = kind === 'audio' ? state.stream?.getAudioTracks() : state.stream?.getVideoTracks()
  tracks?.forEach((track) => {
    track.enabled = enabled
  })
}

function upsertPresence(snapshot?: string): void {
  if (!state.roomId || !state.isApproved) return
  const map = readParticipants()
  const previous = map[appUserId]
  map[appUserId] = {
    id: appUserId,
    name: state.name,
    email: state.email || 'unknown@example.com',
    isHost: state.isHost,
    mic: state.mic,
    camera: state.camera,
    handRaised: state.handRaised,
    lastReaction: previous?.lastReaction,
    reactionAt: previous?.reactionAt,
    reactionId: previous?.reactionId,
    snapshot: snapshot || previous?.snapshot,
    lastSeen: Date.now(),
  }
  writeParticipants(map)
  state.roomChannel?.postMessage({ type: 'presence-updated' })
}

function removePresence(): void {
  const map = readParticipants()
  delete map[appUserId]
  writeParticipants(map)
}

function cleanupStaleParticipants(): void {
  const now = Date.now()
  const map = readParticipants()
  let changed = false
  Object.keys(map).forEach((id) => {
    if (now - map[id].lastSeen > PRESENCE_TTL_MS) {
      delete map[id]
      changed = true
    }
  })
  if (changed) {
    writeParticipants(map)
    state.roomChannel?.postMessage({ type: 'presence-updated' })
  }
}

function renderParticipants(): void {
  if (!participantsGrid) return
  const participants = Object.values(readParticipants()).sort((a, b) => Number(b.isHost) - Number(a.isHost))
  participants.forEach((participant) => {
    if (!participant.reactionId || !participant.lastReaction) return
    if (renderedReactions.has(participant.reactionId)) return
    renderedReactions.add(participant.reactionId)
    emitReactionBubble(participant.lastReaction)
  })
  participantCount && (participantCount.textContent = `${participants.length} joined`)
  participantsGrid.innerHTML = participants
    .map((participant) => {
      const isSelf = participant.id === appUserId
      const adminControls = state.isHost && !isSelf
        ? `<div class="admin-controls">
            <button data-user="${participant.id}" data-action="force-mute">Mute</button>
            <button data-user="${participant.id}" data-action="force-camera-off">Cam Off</button>
            <button data-user="${participant.id}" data-action="remove" class="danger">Remove</button>
          </div>`
        : ''
      return `<article class="tile ${participant.isHost ? 'host-tile' : ''}">
        <div class="tile-top">
          <strong>${escapeHtml(participant.name)} ${isSelf ? '(You)' : ''}</strong>
          <span>${participant.isHost ? 'Host/Admin' : 'Participant'}</span>
        </div>
        <div class="badges">
          ${participant.handRaised ? '<span class="badge hand">✋ Hand Raised</span>' : ''}
          ${participant.lastReaction && participant.reactionAt && Date.now() - participant.reactionAt < 12000 ? `<span class="badge reaction">${participant.lastReaction}</span>` : ''}
        </div>
        <div class="participant-preview">
          ${participant.snapshot ? `<img src="${participant.snapshot}" alt="${escapeAttribute(participant.name)}" />` : '<div class="placeholder">No camera preview</div>'}
        </div>
        <div class="status-strip">
          <span>${participant.mic ? 'Mic on' : 'Mic muted'}</span>
          <span>${participant.camera ? 'Camera on' : 'Camera off'}</span>
        </div>
        ${adminControls}
      </article>`
    })
    .join('')

  participantsGrid.querySelectorAll<HTMLButtonElement>('button[data-user]').forEach((button) => {
    button.addEventListener('click', () => {
      const targetId = button.dataset.user
      const action = button.dataset.action as AdminAction
      if (!targetId || !action) return
      state.roomChannel?.postMessage({ type: 'admin-action', targetId, action })
    })
  })
}

function handleAdminAction(action: AdminAction): void {
  if (action === 'force-mute') {
    state.mic = false
    toggleTrack('audio', false)
  } else if (action === 'force-camera-off') {
    state.camera = false
    toggleTrack('video', false)
  } else if (action === 'remove') {
    alert('Host removed you from meeting.')
    leaveMeeting()
    return
  }
  updateMediaButtons()
  upsertPresence()
}

function sendChat(): void {
  const text = (chatInput?.value || '').trim()
  if (!text || !state.roomId || !state.isApproved) return
  const messages = readChat()
  messages.push({ id: crypto.randomUUID(), userId: appUserId, userName: state.name, text, sentAt: Date.now() })
  writeChat(messages)
  if (chatInput) chatInput.value = ''
  renderChat()
  state.roomChannel?.postMessage({ type: 'chat-updated' })
}

function setReaction(reaction: string): void {
  if (!state.roomId || !state.isApproved) return
  const map = readParticipants()
  const participant = map[appUserId]
  if (!participant) return
  map[appUserId] = {
    ...participant,
    lastReaction: reaction,
    reactionAt: Date.now(),
    reactionId: crypto.randomUUID(),
    lastSeen: Date.now(),
  }
  writeParticipants(map)
  state.roomChannel?.postMessage({ type: 'presence-updated' })
  emitReactionBubble(reaction)
}

const renderedReactions = new Set<string>()

function emitReactionBubble(reaction: string): void {
  if (!reactionFeed) return
  const bubble = document.createElement('span')
  bubble.className = 'reaction-float'
  bubble.textContent = reaction
  const left = 8 + Math.random() * 78
  bubble.style.left = `${left}%`
  reactionFeed.appendChild(bubble)
  window.setTimeout(() => bubble.remove(), 3000)
}

function renderChat(): void {
  if (!chatMessages) return
  const messages = readChat().slice(-80)
  chatMessages.innerHTML = messages.length
    ? messages.map((message) => `<div class="chat-row ${message.userId === appUserId ? 'self' : ''}"><strong>${escapeHtml(message.userName)}</strong><p>${escapeHtml(message.text)}</p></div>`).join('')
    : '<p class="dimmed">No messages yet.</p>'
}

function leaveMeeting(): void {
  removePresence()
  window.location.href = `${window.location.origin}${window.location.pathname}`
}

function populateLanguageSelects(): void {
  if (!speakerLanguage || !listenerLanguage) return
  const options = LANGUAGE_OPTIONS.map((language) => `<option value="${escapeAttribute(language)}">${escapeHtml(language)}</option>`).join('')
  speakerLanguage.innerHTML = options
  listenerLanguage.innerHTML = options
  speakerLanguage.value = 'Urdu'
  listenerLanguage.value = 'English'
}

function getTranslatedSentence(language: string, key: ClipKey): string {
  const direct = translatedPhrases[language]?.[key]
  if (direct) return direct
  return `${translatedPhrases.English[key]} [${language}]`
}

async function sendOtp(email: string): Promise<void> {
  const delivered = await tryServerOtpDelivery(email)
  if (delivered.ok) {
    setJoinStatus(`Code sent to ${email}.`)
    showJoinStep(2)
  } else {
    setJoinStatus(delivered.message || 'Failed to send email OTP. Check SMTP settings.')
  }
}

async function verifyOtp(email: string, inputCode: string): Promise<boolean> {
  try {
    const response = await fetch('/api/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code: inputCode }),
    })
    return response.ok
  } catch {
    return false
  }
}

function setJoinStatus(text: string): void {
  if (joinStatus) joinStatus.textContent = text
}

function showJoinStep(step: 1 | 2 | 3): void {
  joinStep1?.classList.toggle('hidden', step !== 1)
  joinStep2?.classList.toggle('hidden', step !== 2)
  joinStep3?.classList.toggle('hidden', step !== 3)
}

function startJoinPolling(): void {
  stopJoinPolling()
  state.joinPollTimer = window.setInterval(() => {
    pollJoinStatus()
  }, 1500)
}

function stopJoinPolling(): void {
  if (state.joinPollTimer) {
    window.clearInterval(state.joinPollTimer)
    state.joinPollTimer = undefined
  }
}

async function tryServerOtpDelivery(email: string): Promise<{ ok: boolean; message?: string }> {
  try {
    const response = await fetch('/api/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    if (response.ok) return { ok: true }
    const error = (await response.json().catch(() => ({}))) as { message?: string }
    return { ok: false, message: error.message }
  } catch {
    return { ok: false, message: 'Unable to reach email server.' }
  }
}

function requestAutoAllowKey(): string {
  return `${ROOM_PREFIX}-${state.roomId}-auto-allow`
}

function participantKey(): string {
  return `${ROOM_PREFIX}-${state.roomId}-participants`
}

function chatKey(): string {
  return `${ROOM_PREFIX}-${state.roomId}-chat`
}

function joinRequestKey(): string {
  return `${ROOM_PREFIX}-${state.roomId}-join-requests`
}

function authSessionKey(): string {
  return `${ROOM_PREFIX}-${state.roomId}-auth-${appUserId}`
}

function readParticipants(): Record<string, Participant> {
  return parseJson(localStorage.getItem(participantKey()), {})
}
function writeParticipants(data: Record<string, Participant>): void {
  localStorage.setItem(participantKey(), JSON.stringify(data))
}
function readChat(): ChatMessage[] {
  return parseJson(localStorage.getItem(chatKey()), [])
}
function writeChat(data: ChatMessage[]): void {
  localStorage.setItem(chatKey(), JSON.stringify(data))
}
function readJoinRequests(): JoinRequest[] {
  return parseJson(localStorage.getItem(joinRequestKey()), [])
}
function writeJoinRequests(data: JoinRequest[]): void {
  localStorage.setItem(joinRequestKey(), JSON.stringify(data))
}

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function setAuthenticatedSession(): void {
  localStorage.setItem(authSessionKey(), '1')
}

function hasAuthenticatedSession(): boolean {
  return localStorage.getItem(authSessionKey()) === '1'
}

function captureFrame(video: HTMLVideoElement): string | null {
  if (!video.videoWidth || !video.videoHeight) return null
  const canvas = document.createElement('canvas')
  canvas.width = 240
  canvas.height = 140
  const context = canvas.getContext('2d')
  if (!context) return null
  context.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.7)
}

function sanitizeName(input?: string): string {
  const value = (input || '').trim()
  return value || `Guest-${appUserId.slice(0, 4)}`
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email)
}

function createRoomCode(): string {
  return Math.random().toString(36).slice(2, 8)
}

function getOrCreateSessionId(): string {
  const existing = sessionStorage.getItem('nexus-user-id')
  if (existing) return existing
  const id = crypto.randomUUID()
  sessionStorage.setItem('nexus-user-id', id)
  return id
}

function showDeviceError(message: string): void {
  if (!deviceError) return
  deviceError.textContent = message
  deviceError.classList.remove('hidden')
}

function hideDeviceError(): void {
  if (!deviceError) return
  deviceError.classList.add('hidden')
}

function wireServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return
  window.addEventListener('load', async () => {
    try {
      const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname)
      if (isLocal) {
        const regs = await navigator.serviceWorker.getRegistrations()
        await Promise.all(regs.map((reg) => reg.unregister()))
      } else {
        await navigator.serviceWorker.register('/sw.js')
      }
    } catch {
      // noop
    }
  })
}

function wireInstallPrompt(): void {
  if (!installBtn) return
  type BeforeInstallPromptEvent = Event & {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
  }
  let deferredPrompt: BeforeInstallPromptEvent | null = null
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    installBtn.disabled = false
  })
  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    deferredPrompt = null
    installBtn.disabled = true
  })
}

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null
}

function startGoogleContinue(): void {
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || ''
  if (!clientId) {
    setJoinStatus('Google login unavailable. Set VITE_GOOGLE_CLIENT_ID in .env.')
    return
  }

  type GoogleCredentialResponse = { credential: string }
  type GoogleAccounts = {
    id: {
      initialize: (options: {
        client_id: string
        callback: (response: GoogleCredentialResponse) => void
      }) => void
      prompt: () => void
    }
  }

  const google = (window as Window & { google?: { accounts: GoogleAccounts } }).google
  if (!google?.accounts?.id) {
    setJoinStatus('Google SDK not loaded. Please refresh page.')
    return
  }

  google.accounts.id.initialize({
    client_id: clientId,
    callback: (response: GoogleCredentialResponse) => {
      const payload = decodeJwtPayload(response.credential)
      const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : ''
      const name = typeof payload.name === 'string' ? payload.name : ''
      if (!email || !isValidEmail(email)) {
        setJoinStatus('Google account email not available.')
        return
      }
      if (joinEmailInput) joinEmailInput.value = email
      if (joinNameInput && name) joinNameInput.value = name
      setJoinStatus('Google account selected. Now click Send 6 Digit Code.')
    },
  })
  google.accounts.id.prompt()
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const parts = token.split('.')
    if (parts.length < 2) return {}
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const decoded = atob(base64)
    return JSON.parse(decoded) as Record<string, unknown>
  } catch {
    return {}
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function escapeAttribute(value: string): string {
  return escapeHtml(value)
}

window.addEventListener('beforeunload', () => {
  removePresence()
  state.roomChannel?.close()
  if (state.heartbeatTimer) window.clearInterval(state.heartbeatTimer)
  if (state.snapshotTimer) window.clearInterval(state.snapshotTimer)
  if (state.joinPollTimer) window.clearInterval(state.joinPollTimer)
  state.stream?.getTracks().forEach((track) => track.stop())
})
