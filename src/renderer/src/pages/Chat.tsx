import type { JSX } from 'react'
import { ChatRoom } from '@/chat/ChatRoom'

/** 큰 창의 「대화」 (따로 뜨는 대화 창과 같은 부품) */
export function Chat(): JSX.Element {
  return <ChatRoom />
}
