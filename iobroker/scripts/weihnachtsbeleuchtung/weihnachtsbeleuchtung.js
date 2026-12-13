const weihnachtsbeleuchtungSwitch = 'shelly.0.shellyplugsg3#8cbfeaa12270#1.Relay0.Switch';

schedule({ astro: 'sunset' }, () => {
    setState(weihnachtsbeleuchtungSwitch, true, false);
});

schedule('0 1 * * *', () => {
    setState(weihnachtsbeleuchtungSwitch, false, false);
});
