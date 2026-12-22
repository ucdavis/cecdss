export const FireLegend = () => (
  <div className='esriLegendService'>
    <div className='esriLegendServiceLabel'>Fire Hazard Severity Zones</div>
    {[
      ['#ffbebe', 'Very High (State)'],
      ['#ff0000', 'Very High (Local)'],
      ['#ffaa00', 'High'],
      ['#ffff00', 'Moderate']
    ].map(([color, label]) => (
      <div key={label} className='d-flex align-items-center my-1'>
        <span
          className='mr-2'
          style={{ background: color, width: 20, height: 20, flexShrink: 0 }}
        />
        {label}
      </div>
    ))}
    <small>
      CAL FIRE state zones (2024) and recommended local zones (2025).
    </small>
  </div>
);
