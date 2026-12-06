import { useEffect, useState } from 'react'
import { ensureOxford, ensureSeed } from '@/data/load'
import { autoBackupIfDue, requestPersistentStorage } from '@/backup/backup'
import { AddWord } from '@/features/add/AddWord'
import { CheckScreen } from '@/features/check/CheckScreen'
import { Home, type Screen } from '@/features/home/Home'
import { SettingsScreen } from '@/features/settings/SettingsScreen'
import { StatsScreen } from '@/features/stats/StatsScreen'
import { WordsScreen } from '@/features/words/WordsScreen'
import { DecisionsScreen } from '@/features/words/DecisionsScreen'
import { Study } from '@/features/study/Study'

export default function App() {
  const [ready, setReady] = useState(false)
  const [screen, setScreen] = useState<Screen>('home')
  // 홈으로 돌아올 때마다 새로 계산하도록 key 를 바꾼다
  const [homeKey, setHomeKey] = useState(0)

  useEffect(() => {
    void ensureSeed().then(ensureOxford).then(() => {
      setReady(true)
      void requestPersistentStorage()
      void autoBackupIfDue()
    })
  }, [])

  const home = () => {
    setHomeKey((k) => k + 1)
    setScreen('home')
  }

  if (!ready) return <p className="p-8 text-center text-muted-foreground">준비 중…</p>

  switch (screen) {
    case 'study':
      return <Study onExit={home} onDecisions={() => setScreen('decisions')} />
    case 'placement':
      return <CheckScreen mode="placement" onExit={home} />
    case 'screening':
      return <CheckScreen mode="screening" onExit={home} onDecisions={() => setScreen('decisions')} />
    case 'add':
      return <AddWord onExit={home} />
    case 'settings':
      return <SettingsScreen onExit={home} />
    case 'stats':
      return <StatsScreen onExit={home} />
    case 'words':
      return <WordsScreen onExit={home} />
    case 'decisions':
      return <DecisionsScreen onExit={home} />
    default:
      return <Home key={homeKey} go={setScreen} />
  }
}
