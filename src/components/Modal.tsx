import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { ScrollArea } from './ScrollArea'

type ModalProps = {
  title: string
  onClose: () => void
  children: ReactNode
  width?: string
}

export function Modal({ title, onClose, children, width = '72rem' }: ModalProps) {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={event => {
        event.stopPropagation()
        event.preventDefault()
        onClose()
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="
        fixed inset-0 m-auto max-h-none max-w-none overflow-visible bg-transparent
        text-[#dcf2ff] backdrop:bg-[#00071099]
      "
    >
      <div style={{ width }} className="
        relative flex max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-1.5rem)] flex-col
        rounded-lg border border-[#38cce8] bg-[#000912]
        bg-[radial-gradient(at_50%_0,#08415873,transparent_68%)]
        shadow-[0_0_0_.5px_#38cce8,inset_0_0_5px_#12a9e494,0_0_8px_#12a9e494,0_24px_48px_-12px_#000b]
        before:absolute before:-top-2.5 before:right-4 before:h-2.5 before:w-36 before:max-w-[50%] before:-skew-x-[36deg]
        before:rounded-t-md before:border before:border-b-0 before:border-[#38cce8]
        before:bg-[linear-gradient(#106581,#03263b)] before:shadow-[0_0_6px_#12a9e494]
      ">
        <header className="
          flex h-11 shrink-0 items-center justify-between rounded-t-lg pr-2 pl-4
          bg-[linear-gradient(130deg,transparent_calc(100%-144px),#00041459_calc(100%-144px),transparent_calc(100%-64px)),linear-gradient(#106581,#073950_52%,#03263b)]
          shadow-[inset_0_1px_4px_#38cce8,inset_0_-2px_#147aa3]
        ">
          <h2 id={titleId} className="min-w-0 truncate font-sans text-xl leading-tight font-bold text-[#f4fbff] uppercase text-shadow-[0_1px_3px_#000] max-sm:text-sm">
            {title}
          </h2>
          <button type="button" aria-label={`Close ${title}`} onClick={onClose}
            className="grid size-6 shrink-0 place-items-center rounded-[5px] border border-[#1c7294] bg-[#000c18] text-[#82dafa] shadow-[0_0_4px_#12a9e494] hover:text-white">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2 2L14 14M14 2L2 14" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
        </header>
        <ScrollArea axis="vertical" className="min-h-0 overflow-hidden rounded-b-lg">
          <div className="
            px-5 py-2.5 text-sm leading-[1.35] max-sm:px-2.5
            bg-[linear-gradient(#1b7a9a16_1px,transparent_1px),linear-gradient(90deg,#1b7a9a16_1px,transparent_1px),radial-gradient(#198ab34d_1px,transparent_1px)]
            bg-size-[24px_24px,24px_24px,120px_96px]
          ">
            {children}
          </div>
        </ScrollArea>
      </div>
    </dialog>
  )
}
