import argparse, platform, socket, uuid, time, requests, psutil

def local_ip():
    s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
    try:
        s.connect(('8.8.8.8',80)); return s.getsockname()[0]
    except Exception: return '127.0.0.1'
    finally: s.close()

def mac_address():
    x=uuid.getnode(); return ':'.join(f'{(x>>i)&255:02X}' for i in range(40,-1,-8))

def disk_gb():
    root='C:\\' if platform.system()=='Windows' else '/'
    return round(psutil.disk_usage(root).total/1024**3)

def collect():
    vm=psutil.virtual_memory()
    system=platform.system()
    return {
      'hostname':socket.gethostname(),
      'device_type':'Laptop' if system=='Windows' else 'Desktop',
      'category':'Computer',
      'manufacturer':'', 'model':'', 'serial_number':'',
      'cpu':platform.processor() or platform.machine(),
      'ram_gb':round(vm.total/1024**3),
      'disk_gb':disk_gb(),
      'operating_system':f'{system} {platform.release()}',
      'ip_address':local_ip(),
      'mac_address':mac_address()
    }

def main():
    p=argparse.ArgumentParser(description='Asset IT endpoint inventory agent')
    p.add_argument('--server',default='http://localhost:4000')
    p.add_argument('--token',required=True)
    p.add_argument('--interval',type=int,default=0,help='Seconds between inventory reports; 0 = once')
    args=p.parse_args()
    while True:
        data=collect()
        try:
            r=requests.post(args.server.rstrip('/')+'/api/agent/inventory',json=data,headers={'x-agent-token':args.token},timeout=15)
            print(f'[{time.strftime("%Y-%m-%d %H:%M:%S")}] {r.status_code}: {r.text[:300]}')
        except Exception as e: print('Agent error:',e)
        if args.interval<=0: break
        time.sleep(args.interval)
if __name__=='__main__': main()
