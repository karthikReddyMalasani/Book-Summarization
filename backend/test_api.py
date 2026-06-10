import requests
try:
    res = requests.post("http://127.0.0.1:8000/login", json={"login_identifier":"test", "password":"password"})
    print("STATUS:", res.status_code)
    print("TEXT:", res.text)
except Exception as e:
    print("EXCEPTION:", e)
