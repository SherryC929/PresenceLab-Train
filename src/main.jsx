import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas } from '@react-three/fiber'
import { MathUtils } from 'three'
import { Entrance, PhotoPanorama, Train, VideoPanorama } from './Scenes'
import LookControls from './LookControls'
import config from './scenes.json'
import { assetUrl } from './assetUrl'
import './style.css'

const { center, radius } = config.train.photoSphere
// 10 m covers the carriage's full extent around the world origin.
const cameraFar = Math.max(100, radius + Math.hypot(...center) + Math.abs(config.train.elevation) + 10)

function initialView(location) {
  const position = [...(location.initialPosition ?? [0, 0, 0])]
  position[1] += location.elevation ?? 0
  return {
    position,
    yaw: MathUtils.degToRad(location.initialDirection.yawDegrees),
    pitch: MathUtils.degToRad(location.initialDirection.pitchDegrees),
    fov: 80
  }
}

class Boundary extends React.Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    return this.state.error
      ? <p className="status" role="alert">{this.state.error.message}</p>
      : this.props.children
  }
}

function makeSceneMedia(location) {
  const video = document.createElement('video')
  video.preload = 'auto'
  video.playsInline = true
  video.loop = location.loop
  video.volume = location.audio.initialVolume
  video.src = assetUrl(location.video)
  const settings = location.music
  let music
  if (settings) {
    music = document.createElement('audio')
    music.preload = 'auto'
    music.loop = settings.loop
    music.volume = video.volume * settings.gain
    music.src = assetUrl(settings.src)
  }
  return { video, music, musicGain: settings?.gain, resume: true }
}

function pauseScene({ video, music }) {
  video.pause()
  music?.pause()
}

function App() {
  const [place, setPlace] = useState('train')
  const [locked, setLocked] = useState(false)
  const [aimed, setAimed] = useState(null)
  const [inputStatus, setInputStatus] = useState('')
  const [playFailure, setPlayFailure] = useState('')
  const [musicUnavailable, setMusicUnavailable] = useState(false)
  const [mediaState, setMediaState] = useState(null)
  const currentPlace = useRef('train')
  const world = useRef(null)
  const entrance = useRef(null)
  const media = useRef(new Map())
  const views = useRef(null)
  if (!views.current) {
    views.current = Object.fromEntries(Object.entries(config).map(([key, value]) => [key, initialView(value)]))
  }

  const location = config[place]
  const walking = place === 'train'
  const activeMedia = media.current.get(place)
  const { video, music } = activeMedia ?? {}
  const playback = mediaState?.video === video ? mediaState : null
  const ready = Boolean(video && !video.error && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA)

  const play = useCallback((entry, destination) => {
    const { video, music } = entry
    setPlayFailure('')
    if (video.ended) video.currentTime = 0
    // Start both within the user gesture so the browser can authorize sound.
    const handleFailure = (element, error) => {
      if (currentPlace.current !== destination || error.name === 'AbortError') return
      if (element === music && error.name !== 'NotAllowedError') {
        setMusicUnavailable(true)
        return
      }
      pauseScene(entry)
      if (!element.error) setPlayFailure(error.name)
    }
    video.play().catch(error => handleFailure(video, error))
    if (music && !music.error) music.play().catch(error => handleFailure(music, error))
  }, [])

  const enter = useCallback(destination => {
    const previous = currentPlace.current
    if (destination === previous) return
    const leaving = media.current.get(previous)
    if (leaving) pauseScene(leaving)
    currentPlace.current = destination
    setAimed(null)
    setInputStatus('')
    setPlayFailure('')
    setMusicUnavailable(false)
    if (document.pointerLockElement) document.exitPointerLock()
    if (config[destination].video) {
      let next = media.current.get(destination)
      if (!next) {
        next = makeSceneMedia(config[destination])
        media.current.set(destination, next)
      }
      // Call play directly in the navigation gesture. Keep the element and its
      // currentTime for return visits, including when the viewer has paused it.
      if (next.resume) play(next, destination)
    }
    setPlace(destination)
  }, [play])

  useEffect(() => {
    if (!video) return
    const sync = () => {
      if (music) {
        music.muted = video.muted
        music.volume = video.volume * activeMedia.musicGain
        if (video.paused || video.error) music.pause()
      }
      setMediaState({ video, paused: video.paused, muted: video.muted, volume: video.volume, error: video.error })
    }
    const showMusicError = () => setMusicUnavailable(Boolean(music.error))
    music?.addEventListener('error', showMusicError)
    if (music) showMusicError()
    const events = ['loadeddata', 'canplay', 'playing', 'play', 'pause', 'ended', 'volumechange', 'error']
    events.forEach(name => video.addEventListener(name, sync))
    sync()
    return () => {
      events.forEach(name => video.removeEventListener(name, sync))
      music?.removeEventListener('error', showMusicError)
    }
  }, [activeMedia, video, music])

  useEffect(() => {
    const videos = media.current
    return () => {
      for (const entry of videos.values()) {
        pauseScene(entry)
        for (const element of [entry.video, entry.music].filter(Boolean)) {
          element.removeAttribute('src')
          element.load()
        }
      }
      videos.clear()
    }
  }, [])

  const audioBlocked = playFailure === 'NotAllowedError'
  const togglePlayback = () => {
    activeMedia.resume = video.paused
    if (video.paused) {
      if (audioBlocked) {
        video.muted = false
        if (music) music.muted = false
      }
      play(activeMedia, place)
    } else {
      pauseScene(activeMedia)
    }
  }

  const status = playback?.error
    ? 'Video unavailable. Check the local media files and browser decoding support.'
    : audioBlocked ? 'Sound playback was blocked. Select Play with sound.'
      : playFailure ? 'Video could not start. Select Play to retry.'
        : inputStatus || (video && !ready ? 'Loading video…' : musicUnavailable ? 'Chapel music unavailable.' : '')

  return <main>
    <Boundary>
      <Canvas camera={{ near: .03, far: cameraFar, fov: 80 }} dpr={[1, 2]} onCreated={({ gl }) => { gl.xr.enabled = true }}>
        <Suspense fallback={null}><Train world={world} active={walking} /></Suspense>
          <Suspense fallback={<PhotoLoading onStatus={setInputStatus} />}>
            {walking && <PhotoPanorama location={location} />}
            {ready && <VideoPanorama key={place} video={video} location={location} />}
            {location.entrance && <Entrance entrance={location.entrance} aim={entrance}
              video={video} ready={ready} hovered={Boolean(aimed)} />}
          </Suspense>
        <LookControls key={place} view={views.current[place]} walking={walking} world={world}
          entrance={entrance} onAim={setAimed} onEnter={enter} onLockChange={setLocked} onStatus={setInputStatus} />
      </Canvas>
    </Boundary>
    <header><span>DUKE / DKU · PRESENCE LAB</span><h1>{location.title}</h1></header>
    <div aria-hidden="true" className={`crosshair ${aimed ? 'interactive' : ''}`}>
      +{aimed && location.entrance && <span className="aim-label">{location.entrance.label}</span>}
    </div>
    <footer>
      <span>{locked ? (walking ? 'WASD · Esc to release' : 'Esc to release') : 'Click to look'}</span>
      {video && <nav aria-label="Scene controls">
        <button onClick={togglePlayback} disabled={Boolean(playback?.error)}>
          {audioBlocked ? 'Play with sound' : (playback?.paused ?? video.paused) ? 'Play' : 'Pause'}
        </button>
        <button onClick={() => { video.muted = !video.muted }}
          disabled={Boolean(playback?.error)}>{(playback?.muted ?? video.muted) ? 'Unmute' : 'Mute'}</button>
        <label className="volume">Volume
          <input type="range" min="0" max="100" value={Math.round((playback?.volume ?? video.volume) * 100)}
            onChange={event => { video.volume = Number(event.target.value) / 100 }}
            disabled={Boolean(playback?.error)} />
        </label>
        <button onClick={() => enter(location.back.target)}>{location.back.label}</button>
      </nav>}
    </footer>
    {status && <p className="status" role="status">{status}</p>}
  </main>
}

function PhotoLoading({ onStatus }) {
  useEffect(() => {
    onStatus('Loading photo…')
    return () => onStatus(status => status === 'Loading photo…' ? '' : status)
  }, [onStatus])
  return null
}

createRoot(document.getElementById('root')).render(<App />)
