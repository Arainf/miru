// The React Bits parts of the page. Each replaces plain words that are already there, so the page works without them.
import { createRoot } from 'react-dom/client';
import CountUp from './react-bits/CountUp.jsx';
import Magnet from './react-bits/Magnet.jsx';
import ScrollVelocity from './react-bits/ScrollVelocity.jsx';

const tape = document.querySelector('.tape');
const words = [...tape.querySelectorAll('li')].map((li) => li.textContent);
const line = (list) => (
  <>
    {list.map((w) => (
      <span className="read" key={w}>
        {w}
      </span>
    ))}
  </>
);
tape.setAttribute('aria-hidden', 'true');
createRoot(tape).render(
  <ScrollVelocity
    texts={[line(words), line([...words].reverse())]}
    velocity={46}
    numCopies={4}
    className="lane"
    parallaxClassName="lane-box"
    scrollerClassName="lane-row"
  />,
);

for (const el of document.querySelectorAll('[data-count]')) {
  const [, prefix, number, suffix] = /^(\D*)([\d.,]+)(.*)$/.exec(el.textContent.trim());
  const decimals = number.split('.')[1]?.length ?? 0;
  createRoot(el).render(
    <CountUp
      to={Number(number.replaceAll(',', ''))}
      decimals={decimals}
      separator=","
      prefix={prefix}
      suffix={suffix}
      duration={1.6}
    />,
  );
}

const offer = document.querySelector('.offer .pull');
const { href, textContent } = offer.querySelector('a');
createRoot(offer).render(
  <Magnet padding={70} magnetStrength={5}>
    <a className="button" href={href}>
      {textContent}
    </a>
  </Magnet>,
);
