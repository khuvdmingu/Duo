/*
 * 누를 때마다 바로 저장하는 화면의 줄 세우기 (12/27).
 * 차례대로 하나씩 저장하되, 하나가 실패해도(저장 공간 부족, DB 닫힘) 뒤의 것은 계속 저장한다.
 * 예전엔 앞이 실패한 약속(promise)에 뒤를 이어 붙여서, 한 번 실패하면 그 판의 나머지가 모두 저장되지 않은 채 카드만 넘어갔다.
 */
export class SaveQueue {
  private tail: Promise<void> = Promise.resolve()
  private failed: (() => Promise<void>)[] = []

  add(job: () => Promise<void>): void {
    this.tail = this.tail.then(async () => {
      try {
        await job()
      } catch (e) {
        console.warn('저장 실패, 판을 끝낼 때 다시 저장한다', e)
        this.failed.push(job)
      }
    })
  }

  /** 줄에 선 것을 다 저장하고, 실패했던 것을 한 번 더 저장한다. 그래도 안 되면 남겨 두고 던진다 (다시 부르면 또 해 본다) */
  async flush(): Promise<void> {
    await this.tail
    while (this.failed.length) {
      await this.failed[0]()
      this.failed.shift()
    }
  }

  /** 줄에 선 것이 끝나기만 기다리고, 실패한 것은 버린다 (저장하지 않고 나갈 때) */
  async drop(): Promise<void> {
    await this.tail
    this.failed = []
  }
}
