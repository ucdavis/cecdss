export const FeedstockBiomassCompetitionLegend = ({
  kind
}: {
  kind: 'biomass' | 'sawmill';
}) => (
  <div className='esriLegendService'>
    <div className='d-flex align-items-center'>
      <span
        className={
          kind === 'sawmill'
            ? 'sawmill-marker mr-2'
            : 'bg-dark rounded-circle mr-2'
        }
        style={{ width: 13, height: 13, flexShrink: 0 }}
      />
      <span className='esriLegendServiceLabel'>
        {kind === 'sawmill'
          ? 'Current Sawmills'
          : 'Wood Biomass Energy Facilities'}
      </span>
    </div>
    <a target='_blank' rel='noopener noreferrer' href='https://arcg.is/qeOjO'>
      View in ArcGIS
    </a>
  </div>
);
