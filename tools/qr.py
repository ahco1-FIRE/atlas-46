"""Draws the QR code on the install page. Run only if the web address changes."""
import segno,sys,os
url=sys.argv[1] if len(sys.argv)>1 else 'https://ahco1-fire.github.io/atlas-46/install.html'
segno.make(url,error='m',micro=False).save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','app','install-qr.svg'),scale=8,border=2,dark='#000',light='#fff')
