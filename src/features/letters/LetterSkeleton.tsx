export function LetterSkeleton({reading = false}: {reading?: boolean}) {
  return <div className={'bl-loading wrap' + (reading ? ' bl-loading--reader' : '')} role="status">
    <span>{reading ? 'Đang mở lá thư…' : 'Đang mở hộp thư…'}</span>
    <div className="bl-skeleton" aria-hidden="true">
      {reading ? <div className="bl-skeleton-paper"><i/><i/><i/></div> :
        <><div className="bl-skeleton-heading"/><div className="bl-skeleton-envelopes"><i/><i/><i/></div></>}
    </div>
  </div>
}
